-- Shared discovery scheduler. The older discovery_sessions table is left intact.
-- SQL Editor order for a wiped project: run schema_new.sql, then this file.
-- This file is safe to re-run; it does not insert demo requests or erase bookings.
-- Existing discovery_sessions rows are not imported; review any real future commitments before activation.
-- Run this whole file in the Supabase SQL Editor as one transaction.
BEGIN;
DO $$ BEGIN
  IF to_regclass('public.admin_users') IS NULL OR to_regprocedure('public.get_current_admin_role()') IS NULL THEN
    RAISE EXCEPTION 'Run the base ATBPC schema before scheduler setup';
  END IF;
END $$;
DROP POLICY IF EXISTS "Public can schedule discovery sessions" ON public.discovery_sessions;
CREATE TABLE IF NOT EXISTS public.scheduler_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')),
  meeting_type text NOT NULL CHECK (meeting_type IN ('online', 'meet-up')),
  booking_mode text NOT NULL CHECK (booking_mode IN ('timed', 'quick_all_day', 'multiple_days')),
  booking_date date NOT NULL,
  end_date date,
  start_time time,
  name text NOT NULL,
  email text NOT NULL,
  project text NOT NULL,
  details jsonb NOT NULL,
  version integer NOT NULL DEFAULT 1,
  decided_by uuid REFERENCES public.admin_users(id),
  decided_at timestamptz,
  decision_reason text,
  notification_status text NOT NULL DEFAULT 'pending' CHECK (notification_status IN ('pending', 'sent', 'failed')),
  notification_error text,
  CONSTRAINT scheduler_request_selection CHECK (
    (booking_mode = 'timed' AND end_date IS NULL AND start_time IN ('10:00'::time, '14:00'::time, '19:00'::time)) OR
    (booking_mode = 'quick_all_day' AND end_date IS NULL AND start_time IS NULL AND meeting_type = 'meet-up') OR
    (booking_mode = 'multiple_days' AND end_date >= booking_date AND start_time IS NULL AND meeting_type = 'meet-up')
  )
);

CREATE INDEX IF NOT EXISTS scheduler_requests_active_dates_idx ON public.scheduler_requests (booking_date, end_date) WHERE status IN ('pending', 'approved');
CREATE INDEX IF NOT EXISTS scheduler_requests_status_idx ON public.scheduler_requests (status, booking_date);

CREATE TABLE IF NOT EXISTS public.scheduler_blocks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  block_date date NOT NULL,
  start_time time NOT NULL CHECK (start_time IN ('10:00'::time, '14:00'::time, '19:00'::time)),
  reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.admin_users(id),
  removed_at timestamptz,
  removed_by uuid REFERENCES public.admin_users(id)
);
CREATE UNIQUE INDEX IF NOT EXISTS scheduler_blocks_active_slot_idx ON public.scheduler_blocks (block_date, start_time) WHERE removed_at IS NULL;

CREATE TABLE IF NOT EXISTS public.scheduler_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  timezone text NOT NULL DEFAULT 'Asia/Manila',
  fixed_starts time[] NOT NULL DEFAULT ARRAY['10:00'::time, '14:00'::time, '19:00'::time],
  online_weekdays integer[] NOT NULL DEFAULT ARRAY[2, 3, 4],
  meetup_weekdays integer[] NOT NULL DEFAULT ARRAY[3, 4, 5],
  online_duration_minutes integer NOT NULL DEFAULT 30,
  meetup_duration_minutes integer NOT NULL DEFAULT 60,
  lead_days integer NOT NULL DEFAULT 7,
  horizon_months integer NOT NULL DEFAULT 6,
  multiple_days_trailing_workdays integer NOT NULL DEFAULT 3
);
INSERT INTO public.scheduler_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.scheduler_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  actor_id uuid REFERENCES public.admin_users(id),
  action text NOT NULL,
  request_id uuid REFERENCES public.scheduler_requests(id),
  block_id uuid REFERENCES public.scheduler_blocks(id),
  before_state jsonb,
  after_state jsonb
);

ALTER TABLE public.scheduler_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scheduler_blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scheduler_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scheduler_audit ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS scheduler_admin_read_requests ON public.scheduler_requests;
DROP POLICY IF EXISTS scheduler_admin_read_blocks ON public.scheduler_blocks;
DROP POLICY IF EXISTS scheduler_admin_read_settings ON public.scheduler_settings;
DROP POLICY IF EXISTS scheduler_admin_read_audit ON public.scheduler_audit;

CREATE POLICY scheduler_admin_read_requests ON public.scheduler_requests FOR SELECT TO authenticated
  USING (public.get_current_admin_role() IN ('superadmin', 'admin') AND auth.jwt()->>'aal' = 'aal2');
CREATE POLICY scheduler_admin_read_blocks ON public.scheduler_blocks FOR SELECT TO authenticated
  USING (public.get_current_admin_role() IN ('superadmin', 'admin') AND auth.jwt()->>'aal' = 'aal2');
CREATE POLICY scheduler_admin_read_settings ON public.scheduler_settings FOR SELECT TO authenticated
  USING (public.get_current_admin_role() IN ('superadmin', 'admin') AND auth.jwt()->>'aal' = 'aal2');
CREATE POLICY scheduler_admin_read_audit ON public.scheduler_audit FOR SELECT TO authenticated
  USING (public.get_current_admin_role() IN ('superadmin', 'admin') AND auth.jwt()->>'aal' = 'aal2');

CREATE OR REPLACE FUNCTION public.scheduler_date_allowed(p_date date, p_meeting_type text, p_mode text)
RETURNS boolean LANGUAGE plpgsql STABLE SET search_path = public, pg_temp AS $$
DECLARE
  v_today date := (now() AT TIME ZONE 'Asia/Manila')::date;
  v_settings public.scheduler_settings%ROWTYPE;
  v_dow integer;
BEGIN
  SELECT * INTO v_settings FROM public.scheduler_settings WHERE id = 1;
  IF p_date IS NULL OR p_date < v_today + v_settings.lead_days OR
     p_date >= (date_trunc('month', v_today::timestamp) + make_interval(months => v_settings.horizon_months))::date THEN
    RETURN false;
  END IF;
  v_dow := extract(dow FROM p_date)::integer;
  IF p_mode = 'multiple_days' THEN RETURN p_meeting_type = 'meet-up'; END IF;
  IF p_meeting_type = 'online' AND p_mode = 'timed' THEN RETURN v_dow = ANY(v_settings.online_weekdays); END IF;
  IF p_meeting_type = 'meet-up' AND p_mode IN ('timed', 'quick_all_day') THEN RETURN v_dow = ANY(v_settings.meetup_weekdays); END IF;
  RETURN false;
END;
$$;

CREATE OR REPLACE FUNCTION public.scheduler_slots_conflict(p_date date, p_time time, p_other_date date, p_other_time time)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = public, pg_temp AS $$
  SELECT CASE
    WHEN p_date = p_other_date THEN
      p_time = p_other_time OR
      (p_time = '10:00'::time AND p_other_time = '14:00'::time) OR
      (p_time = '14:00'::time AND p_other_time IN ('10:00'::time, '19:00'::time)) OR
      (p_time = '19:00'::time AND p_other_time = '14:00'::time)
    ELSE
      (p_time = '19:00'::time AND p_other_time = '10:00'::time AND p_date + 1 = p_other_date) OR
      (p_time = '10:00'::time AND p_other_time = '19:00'::time AND p_other_date + 1 = p_date)
  END;
$$;

CREATE OR REPLACE FUNCTION public.scheduler_trailing_contains(p_end_date date, p_candidate date)
RETURNS boolean LANGUAGE plpgsql STABLE SET search_path = public, pg_temp AS $$
DECLARE
  v_date date := p_end_date;
  v_count integer := 0;
  v_limit integer;
BEGIN
  SELECT multiple_days_trailing_workdays INTO v_limit FROM public.scheduler_settings WHERE id = 1;
  WHILE v_count < v_limit LOOP
    v_date := v_date + 1;
    IF extract(dow FROM v_date)::integer BETWEEN 1 AND 5 THEN
      v_count := v_count + 1;
      IF v_date = p_candidate THEN RETURN true; END IF;
    END IF;
  END LOOP;
  RETURN false;
END;
$$;

CREATE OR REPLACE FUNCTION public.scheduler_slot_taken(p_date date, p_time time)
RETURNS boolean LANGUAGE plpgsql VOLATILE SET search_path = public, pg_temp AS $$
DECLARE
  v_request public.scheduler_requests%ROWTYPE;
  v_slot time;
  v_day date;
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.scheduler_blocks b WHERE b.removed_at IS NULL
    AND public.scheduler_slots_conflict(p_date, p_time, b.block_date, b.start_time)
  ) THEN RETURN true; END IF;

  FOR v_request IN SELECT * FROM public.scheduler_requests WHERE status IN ('pending', 'approved') LOOP
    IF v_request.booking_mode = 'timed' THEN
      IF public.scheduler_slots_conflict(p_date, p_time, v_request.booking_date, v_request.start_time) THEN RETURN true; END IF;
    ELSIF v_request.booking_mode = 'quick_all_day' THEN
      FOREACH v_slot IN ARRAY ARRAY['10:00'::time, '14:00'::time, '19:00'::time] LOOP
        IF public.scheduler_slots_conflict(p_date, p_time, v_request.booking_date, v_slot) THEN RETURN true; END IF;
      END LOOP;
    ELSE
      IF public.scheduler_trailing_contains(v_request.end_date, p_date) THEN RETURN true; END IF;
      FOR v_day IN SELECT generate_series(v_request.booking_date, v_request.end_date, interval '1 day')::date LOOP
        FOREACH v_slot IN ARRAY ARRAY['10:00'::time, '14:00'::time, '19:00'::time] LOOP
          IF public.scheduler_slots_conflict(p_date, p_time, v_day, v_slot) THEN RETURN true; END IF;
        END LOOP;
      END LOOP;
    END IF;
  END LOOP;
  RETURN false;
END;
$$;

CREATE OR REPLACE FUNCTION public.scheduler_available(
  p_meeting_type text, p_mode text, p_date date, p_end_date date DEFAULT NULL, p_time time DEFAULT NULL
) RETURNS boolean LANGUAGE plpgsql VOLATILE SET search_path = public, pg_temp AS $$
DECLARE
  v_day date;
  v_slot time;
  v_count integer := 0;
  v_trailing integer;
BEGIN
  IF NOT public.scheduler_date_allowed(p_date, p_meeting_type, p_mode) THEN RETURN false; END IF;
  IF p_mode = 'timed' THEN
    RETURN p_end_date IS NULL AND p_time IN ('10:00'::time, '14:00'::time, '19:00'::time)
      AND NOT public.scheduler_slot_taken(p_date, p_time);
  END IF;
  IF p_mode = 'quick_all_day' THEN
    IF p_end_date IS NOT NULL OR p_time IS NOT NULL THEN RETURN false; END IF;
    FOREACH v_slot IN ARRAY ARRAY['10:00'::time, '14:00'::time, '19:00'::time] LOOP
      IF public.scheduler_slot_taken(p_date, v_slot) THEN RETURN false; END IF;
    END LOOP;
    RETURN true;
  END IF;
  IF p_mode <> 'multiple_days' OR p_end_date IS NULL OR p_end_date < p_date OR p_time IS NOT NULL OR
     NOT public.scheduler_date_allowed(p_end_date, p_meeting_type, p_mode) THEN RETURN false; END IF;
  FOR v_day IN SELECT generate_series(p_date, p_end_date, interval '1 day')::date LOOP
    v_count := v_count + 1;
    IF v_count > 200 THEN RETURN false; END IF;
    FOREACH v_slot IN ARRAY ARRAY['10:00'::time, '14:00'::time, '19:00'::time] LOOP
      IF public.scheduler_slot_taken(v_day, v_slot) THEN RETURN false; END IF;
    END LOOP;
  END LOOP;
  SELECT multiple_days_trailing_workdays INTO v_trailing FROM public.scheduler_settings WHERE id = 1;
  v_day := p_end_date;
  v_count := 0;
  WHILE v_count < v_trailing LOOP
    v_day := v_day + 1;
    IF extract(dow FROM v_day)::integer BETWEEN 1 AND 5 THEN
      v_count := v_count + 1;
      FOREACH v_slot IN ARRAY ARRAY['10:00'::time, '14:00'::time, '19:00'::time] LOOP
        IF public.scheduler_slot_taken(v_day, v_slot) THEN RETURN false; END IF;
      END LOOP;
    END IF;
  END LOOP;
  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.scheduler_create_request(
  p_details jsonb, p_meeting_type text, p_mode text, p_date date, p_end_date date, p_time time
) RETURNS public.scheduler_requests LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_request public.scheduler_requests%ROWTYPE;
BEGIN
  PERFORM pg_advisory_xact_lock(1648, 3122);
  IF public.scheduler_available(p_meeting_type, p_mode, p_date, p_end_date, p_time) IS NOT TRUE THEN
    RAISE EXCEPTION 'Schedule no longer available' USING ERRCODE = '23P01';
  END IF;
  INSERT INTO public.scheduler_requests (meeting_type, booking_mode, booking_date, end_date, start_time, name, email, project, details)
  VALUES (p_meeting_type, p_mode, p_date, p_end_date, p_time,
    trim(coalesce(p_details->>'firstName', '') || ' ' || coalesce(p_details->>'lastName', '')),
    p_details->>'email', coalesce(p_details->>'projectType', p_details->>'projectCategory', ''), p_details)
  RETURNING * INTO v_request;
  INSERT INTO public.scheduler_audit (action, request_id, after_state) VALUES ('request_created', v_request.id,
    jsonb_build_object('status', v_request.status, 'date', v_request.booking_date, 'mode', v_request.booking_mode));
  RETURN v_request;
END;
$$;

CREATE OR REPLACE FUNCTION public.scheduler_admin_decide(p_id uuid, p_status text, p_expected_version integer, p_reason text DEFAULT NULL)
RETURNS public.scheduler_requests LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_request public.scheduler_requests%ROWTYPE;
  v_previous_status text;
BEGIN
  IF auth.uid() IS NULL OR public.get_current_admin_role() NOT IN ('superadmin', 'admin') OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2' THEN
    RAISE EXCEPTION 'Scheduler admin access required' USING ERRCODE = '42501';
  END IF;
  IF p_status NOT IN ('approved', 'rejected', 'cancelled') THEN RAISE EXCEPTION 'Invalid status' USING ERRCODE = '22023'; END IF;
  PERFORM pg_advisory_xact_lock(1648, 3122);
  SELECT * INTO v_request FROM public.scheduler_requests WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Request not found' USING ERRCODE = 'P0002'; END IF;
  IF p_expected_version IS NULL OR v_request.version <> p_expected_version THEN RAISE EXCEPTION 'Request was changed' USING ERRCODE = '40001'; END IF;
  v_previous_status := v_request.status;
  IF p_status = 'approved' AND v_request.status NOT IN ('pending', 'approved') AND
     public.scheduler_available(v_request.meeting_type, v_request.booking_mode, v_request.booking_date, v_request.end_date, v_request.start_time) IS NOT TRUE THEN
    RAISE EXCEPTION 'Schedule no longer available' USING ERRCODE = '23P01';
  END IF;
  UPDATE public.scheduler_requests SET status = p_status, version = version + 1,
    decided_by = auth.uid(), decided_at = now(), decision_reason = p_reason, updated_at = now()
  WHERE id = p_id RETURNING * INTO v_request;
  INSERT INTO public.scheduler_audit (actor_id, action, request_id, before_state, after_state)
  VALUES (auth.uid(), 'request_decided', p_id, jsonb_build_object('status', v_previous_status, 'version', p_expected_version),
    jsonb_build_object('status', p_status, 'version', v_request.version));
  RETURN v_request;
END;
$$;

CREATE OR REPLACE FUNCTION public.scheduler_admin_toggle_block(p_date date, p_time time)
RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_block public.scheduler_blocks%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR public.get_current_admin_role() NOT IN ('superadmin', 'admin') OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2' THEN
    RAISE EXCEPTION 'Scheduler admin access required' USING ERRCODE = '42501';
  END IF;
  IF p_date < (now() AT TIME ZONE 'Asia/Manila')::date OR extract(dow FROM p_date)::integer NOT IN (2,3,4,5) OR
     p_time NOT IN ('10:00'::time, '14:00'::time, '19:00'::time) THEN
    RAISE EXCEPTION 'Invalid block slot' USING ERRCODE = '22023';
  END IF;
  PERFORM pg_advisory_xact_lock(1648, 3122);
  SELECT * INTO v_block FROM public.scheduler_blocks WHERE block_date = p_date AND start_time = p_time AND removed_at IS NULL FOR UPDATE;
  IF FOUND THEN
    UPDATE public.scheduler_blocks SET removed_at = now(), removed_by = auth.uid() WHERE id = v_block.id;
    INSERT INTO public.scheduler_audit (actor_id, action, block_id, before_state, after_state)
      VALUES (auth.uid(), 'block_removed', v_block.id, jsonb_build_object('date', p_date, 'time', p_time), NULL);
    RETURN false;
  END IF;
  IF public.scheduler_slot_taken(p_date, p_time) THEN
    RAISE EXCEPTION 'Schedule no longer available' USING ERRCODE = '23P01';
  END IF;
  INSERT INTO public.scheduler_blocks (block_date, start_time, created_by) VALUES (p_date, p_time, auth.uid()) RETURNING * INTO v_block;
  INSERT INTO public.scheduler_audit (actor_id, action, block_id, after_state)
    VALUES (auth.uid(), 'block_created', v_block.id, jsonb_build_object('date', p_date, 'time', p_time));
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.scheduler_date_allowed(date, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.scheduler_slots_conflict(date, time, date, time) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.scheduler_trailing_contains(date, date) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.scheduler_slot_taken(date, time) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.scheduler_available(text, text, date, date, time) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.scheduler_create_request(jsonb, text, text, date, date, time) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.scheduler_admin_decide(uuid, text, integer, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.scheduler_admin_toggle_block(date, time) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.scheduler_create_request(jsonb, text, text, date, date, time) TO service_role;
GRANT EXECUTE ON FUNCTION public.scheduler_admin_decide(uuid, text, integer, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.scheduler_admin_toggle_block(date, time) TO authenticated;

-- Fail setup if the key conflict rules do not behave as expected.
DO $$ BEGIN
  IF NOT public.scheduler_slots_conflict('2026-12-17', '10:00', '2026-12-17', '14:00') OR
     public.scheduler_slots_conflict('2026-12-17', '10:00', '2026-12-17', '19:00') OR
     NOT public.scheduler_slots_conflict('2026-12-17', '19:00', '2026-12-18', '10:00') OR
     NOT public.scheduler_trailing_contains('2026-12-18', '2026-12-23') OR
     public.scheduler_trailing_contains('2026-12-18', '2026-12-24') THEN
    RAISE EXCEPTION 'Scheduler conflict policy verification failed';
  END IF;
END $$;
COMMIT;
