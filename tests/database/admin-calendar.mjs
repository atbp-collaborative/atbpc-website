// Run with Node's --experimental-strip-types and @electric-sql/pglite installed.
// PGLITE_MODULE may point to an external temporary install. No live DB is used.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { isSessionConflict, isPublicDateAllowed, addDemoDays, todayInManila } from '../../src/lib/calendar/calendar-demo.ts';
const { PGlite } = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const db = new PGlite();
const actor = '11111111-1111-4111-8111-111111111111';
await db.exec(`
  CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
  CREATE SCHEMA auth;
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;
  CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql AS $$ SELECT jsonb_build_object('aal', current_setting('test.aal', true)) $$;
  CREATE TABLE public.admin_users(id uuid PRIMARY KEY);
  CREATE TABLE public.discovery_sessions(id uuid PRIMARY KEY);
  CREATE FUNCTION public.get_current_admin_role() RETURNS text LANGUAGE sql AS $$ SELECT nullif(current_setting('test.role', true), '') $$;
  INSERT INTO public.admin_users VALUES ('${actor}');
`);
await db.exec(await readFile(new URL('../../supabase/migrations/20261214_supabase_scheduler.sql', import.meta.url), 'utf8'));
const migration = await readFile(new URL('../../supabase/migrations/20261219_admin_calendar_sessions.sql', import.meta.url), 'utf8');
await db.exec(migration);
await db.exec(migration); // Also verify reruns preserve compatibility.
const intakeMigration = await readFile(new URL('../../supabase/migrations/20261220_admin_session_intake.sql', import.meta.url), 'utf8');
await db.exec(intakeMigration);
await db.exec(intakeMigration);
await db.query("SELECT set_config('test.uid', $1, false), set_config('test.aal', 'aal2', false), set_config('test.role', 'admin', false)", [actor]);

const empty = { requests: [], blocks: [], weekdays: [], startHour: 0, endHour: 24 };
let comparisons = 0;
for (const held of [
  { time: '08:15', duration: 45 }, { time: '10:45', duration: 30 },
  { time: '14:00', duration: 360 }, { time: '19:15', duration: 90 },
  { time: '', kind: 'quick-all-day' }, { time: '', kind: 'all-day', endDate: '2099-01-16' },
]) {
  await db.exec('TRUNCATE scheduler_audit, scheduler_requests CASCADE');
  const session = { id: 'held', name: 'Client', email: 'client@example.com', project: 'Project', meetingType: 'meet-up', date: '2099-01-14', status: 'approved', createdAt: '', ...held };
  await db.query(`INSERT INTO scheduler_requests(meeting_type,booking_mode,booking_date,end_date,start_time,duration_minutes,name,email,project,details,source)
    VALUES ('meet-up',$1,$2,$3,$4,$5,'Client','client@example.com','Project','{}','admin')`,
  [held.kind === 'all-day' ? 'multiple_days' : held.kind === 'quick-all-day' ? 'quick_all_day' : 'timed', session.date, held.endDate ?? null, held.time || null, held.duration ?? null]);
  for (const date of ['2099-01-13', '2099-01-14', '2099-01-15', '2099-01-16', '2099-01-19', '2099-01-20', '2099-01-21', '2099-01-22']) {
    for (const [time, duration] of [['00:00', 1440], ['07:30', 45], ['08:30', 30], ['09:00', 30], ['09:45', 45], ['10:00', 30], ['10:30', 15], ['11:00', 30], ['14:15', 30], ['19:00', 60], ['20:45', 45]]) {
      const sql = await db.query('SELECT scheduler_interval_taken($1::date,$2::time,$3::integer) AS taken', [date, time, duration]);
      assert.equal(sql.rows[0].taken, isSessionConflict({ ...empty, requests: [session] }, date, time, duration), JSON.stringify({ held, date, time, duration }));
      comparisons++;
    }
  }
}
await db.exec('TRUNCATE scheduler_audit, scheduler_requests CASCADE');
await db.exec("INSERT INTO scheduler_blocks(block_date,start_time) VALUES ('2099-01-14','10:00')");
for (const time of ['08:00', '10:15', '14:30', '19:00']) {
  const result = await db.query("SELECT scheduler_interval_taken('2099-01-14',$1::time,30) AS taken", [time]);
  assert.equal(result.rows[0].taken, isSessionConflict({ ...empty, blocks: [{ date: '2099-01-14', time: '10:00', duration: 30 }] }, '2099-01-14', time, 30));
}
await db.exec('TRUNCATE scheduler_audit, scheduler_blocks CASCADE');

const create = () => db.query("SELECT * FROM scheduler_admin_create_session('Admin client','admin@example.com','Project','online','2099-01-14','08:15',45,'Notes')");
await db.exec("SELECT set_config('test.role', 'editor', false)");
await assert.rejects(create, error => error.code === '42501');
await db.exec("SELECT set_config('test.role', 'admin', false), set_config('test.aal', 'aal1', false)");
await assert.rejects(create, error => error.code === '42501');
await db.exec("SELECT set_config('test.aal', 'aal2', false)");
// PGlite serializes statements; this checks two queued contenders and atomic
// failure. A multi-connection PostgreSQL concurrency test is still required.
const results = await Promise.allSettled([create(), create()]);
assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
assert.equal(results.filter(result => result.status === 'rejected' && result.reason.code === '23P01').length, 1);
assert.equal((await db.query('SELECT count(*)::int AS n FROM scheduler_requests')).rows[0].n, 1);
assert.equal((await db.query("SELECT count(*)::int AS n FROM scheduler_audit WHERE action = 'admin_session_created'")).rows[0].n, 1);
const created = (await db.query('SELECT * FROM scheduler_requests')).rows[0];
assert.equal(created.status, 'approved');
assert.equal(created.source, 'admin');
await db.query("SELECT scheduler_admin_decide($1,'cancelled',1)", [created.id]);
await create();
await assert.rejects(() => db.query("SELECT scheduler_admin_decide($1,'approved',2)", [created.id]), error => error.code === '23P01');
await assert.rejects(() => db.query("SELECT scheduler_admin_decide($1,'approved',1)", [created.id]), error => error.code === '40001');

// Public creation must see custom admin sessions, including early sessions
// when an all-day request is attempted.
await db.exec('TRUNCATE scheduler_audit, scheduler_requests CASCADE');
let date = addDemoDays(todayInManila(), 8);
while (!isPublicDateAllowed(date, 'meet-up')) date = addDemoDays(date, 1);
await db.query("SELECT scheduler_admin_create_session('Client','client@example.com','Project','online',$1::date,'10:45',30,'')", [date]);
await assert.rejects(() => db.query("SELECT scheduler_create_request($1::jsonb,'meet-up','timed',$2::date,NULL,'14:00')", [JSON.stringify({ firstName: 'Visitor', email: 'visitor@example.com', projectType: 'Project' }), date]), error => error.code === '23P01');
await db.exec('TRUNCATE scheduler_audit, scheduler_requests CASCADE');
await db.query("SELECT scheduler_admin_create_session('Client','client@example.com','Project','online',$1::date,'08:15',45,'')", [date]);
assert.equal((await db.query("SELECT scheduler_available('meet-up','quick_all_day',$1::date) AS available", [date])).rows[0].available, false);
assert.equal((await db.query("SELECT scheduler_available('meet-up','multiple_days',$1::date,$1::date) AS available", [date])).rows[0].available, false);
// Full public-shaped intake is stored for each admin booking mode.
await db.exec('TRUNCATE scheduler_audit, scheduler_requests CASCADE');
const intake = { firstName: 'Alex', middleName: 'Reyes', lastName: 'Santos', title: 'Mr.', email: 'alex@example.com', contactNumber: '09171234567',
  clientAddress: { country: 'Albania', cityName: 'Tirana' }, address: { country: 'Albania', cityName: 'Tirana' },
  projectCategory: 'Shelter', projectTypology: 'Tiny Living', projectType: 'New Structure',
  meetingType: 'meet-up', venue: 'ATBP office', location: 'https://maps.example.com/place',
  bookingMode: 'timed', date: '2099-01-14', endDate: '', startTime: '08:15', endTime: '09:00', notes: 'Project scope' };
const createIntake = payload => db.query('SELECT * FROM scheduler_admin_create_intake($1::jsonb)', [JSON.stringify(payload)]);
await assert.rejects(() => createIntake({ ...intake, contactNumber: '' }), error => error.code === '22023');
await db.exec("SELECT set_config('test.aal', 'aal1', false)");
await assert.rejects(() => createIntake(intake), error => error.code === '42501');
await db.exec("SELECT set_config('test.aal', 'aal2', false)");
const full = (await createIntake(intake)).rows[0];
assert.deepEqual(full.details, intake);
assert.equal(full.name, 'Alex Reyes Santos');
assert.equal(full.duration_minutes, 45);
assert.equal(full.source, 'admin');
assert.equal(full.status, 'approved');
await assert.rejects(() => createIntake({ ...intake, startTime: 'all-day', endTime: '' }), error => error.code === '23P01');
await db.exec('TRUNCATE scheduler_audit, scheduler_requests CASCADE');
const allDay = (await createIntake({ ...intake, startTime: 'all-day', endTime: '' })).rows[0];
assert.equal(allDay.booking_mode, 'quick_all_day');
assert.equal(allDay.start_time, null);
assert.deepEqual(allDay.details.address, intake.address);
await db.exec('TRUNCATE scheduler_audit, scheduler_requests CASCADE');
const range = (await createIntake({ ...intake, bookingMode: 'all-day', endDate: '2099-01-16', startTime: '', endTime: '' })).rows[0];
assert.equal(range.booking_mode, 'multiple_days');
await assert.rejects(() => createIntake({ ...intake, date: '2099-01-20' }), error => error.code === '23P01');
await db.query("SELECT scheduler_admin_decide($1,'cancelled',1)", [range.id]);
await createIntake({ ...intake, date: '2099-01-15' });
await assert.rejects(() => db.query("SELECT scheduler_admin_decide($1,'approved',2)", [range.id]), error => error.code === '23P01');
assert.equal((await db.query("SELECT has_function_privilege('authenticated', 'public.scheduler_admin_create_session(text,text,text,text,date,time,integer,text)', 'EXECUTE') AS allowed")).rows[0].allowed, false);
assert.equal((await db.query("SELECT has_function_privilege('authenticated', 'public.scheduler_admin_create_intake(jsonb)', 'EXECUTE') AS allowed")).rows[0].allowed, true);
await db.close();
console.log(`Database checks passed, including ${comparisons} SQL/TypeScript conflict comparisons.`);
