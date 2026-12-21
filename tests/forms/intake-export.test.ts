import { expect, test } from 'vitest';
import { createIntakeZip, intakeZipNames } from '../../src/lib/admin/intake-zip';
import { applicationCells, intakeCsv, proposalCells, simplifiedIntakeRecord } from '../../src/lib/admin/intake-export';
import type { IntakeRecord } from '../../src/lib/admin/intake';

const zipRecord = {
  id: 'submission-id', kind: 'application', submittedAt: '2026-12-19T18:00:00Z',
  details: { formType: 'studioRegulars', lastName: 'DelaCruz' }, files: [],
  title: 'DelaCruz, Ana', secondary: '', folderName: 'legacy-name',
} satisfies IntakeRecord;

function zipPaths(bytes: Buffer): string[] {
  const paths: string[] = [];
  let offset = 0;
  while (bytes.readUInt32LE(offset) === 0x04034b50) {
    const size = bytes.readUInt32LE(offset + 18);
    const nameSize = bytes.readUInt16LE(offset + 26);
    const extraSize = bytes.readUInt16LE(offset + 28);
    paths.push(bytes.subarray(offset + 30, offset + 30 + nameSize).toString());
    offset += 30 + nameSize + extraSize + size;
  }
  return paths;
}

test('ZIP retains bytes, unique safe paths, UTF-8 names and valid directory offsets', async () => {
  const zip = await createIntakeZip(zipRecord, [
    { field: 'attachments', name: '../plan.pdf', blob: new Blob(['123456789']) },
    { field: 'attachments', name: '../plan.pdf', blob: new Blob(['other']) },
  ]);
  const bytes = Buffer.from(await zip.arrayBuffer());
  const end = bytes.length - 22;
  expect(bytes.readUInt32LE(end)).toBe(0x06054b50);
  expect(bytes.readUInt16LE(end + 10)).toBe(3);
  const central = bytes.readUInt32LE(end + 16);
  expect(bytes.readUInt32LE(central)).toBe(0x02014b50);
  expect(bytes.readUInt32LE(central + 16)).toBe(0xcbf43926);
  expect(bytes.readUInt32LE(central + 42)).toBe(0);
  const nameSize = bytes.readUInt16LE(26);
  expect(zipPaths(bytes)).toEqual([
    '261220 StudioRegular DelaCruz/References/.._plan.pdf',
    '261220 StudioRegular DelaCruz/References/.._plan (2).pdf',
    '261220 StudioRegular DelaCruz/261220_StudioRegular_DelaCruz.csv',
  ]);
  expect(bytes.subarray(30 + nameSize, 30 + nameSize + 9).toString()).toBe('123456789');
  const next = central + 46 + nameSize;
  const offset = bytes.readUInt32LE(next + 42);
  expect(bytes.readUInt32LE(offset)).toBe(0x04034b50);
  expect(bytes.readUInt16LE(offset + 6)).toBe(0x0800);
  expect(central + bytes.readUInt32LE(end + 12)).toBe(end);
});

test.each([
  ['application', 'studioRegulars', 'StudioRegular'],
  ['application', 'internship', 'Internship'],
  ['application', 'apprenticeship', 'Apprenticeship'],
  ['partnership', 'builder', 'Builder'],
  ['partnership', 'consultant', 'Consultant'],
  ['partnership', 'supplier', 'Supplier'],
  ['proposal', '', 'Proposal'],
] as const)('ZIP uses matching names for %s %s and the Philippine submission date', async (kind, program, type) => {
  const record: IntakeRecord = { ...zipRecord, kind, details: {
    formType: program, variant: program, lastName: 'DelaCruz',
    principalDecisionMakers: [{ lastName: 'DelaCruz' }, { lastName: 'Reyes' }],
  } };
  expect(intakeZipNames(record)).toEqual({ filename: `261220_${type}_DelaCruz.zip`, folder: `261220 ${type} DelaCruz` });
  const files = ['resumeFile', 'prcIdFile', 'ptrLicense', 'secRegistration', 'tctDocument', 'lotPlanDocument', 'dorDocument']
    .map(field => ({ field, name: 'random.pdf', blob: new Blob(['pdf']) }));
  const paths = zipPaths(Buffer.from(await (await createIntakeZip(record, files)).arrayBuffer()));
  expect(paths).toEqual(['Resume', 'PRC', 'PTR', 'SEC Registration', 'TCT-OCT-CCT', 'Lot Plan', 'Deed of Restrictions']
    .map(folder => `261220 ${type} DelaCruz/${folder}/random.pdf`).concat(`261220 ${type} DelaCruz/261220_${type}_DelaCruz.csv`));
});

test('ZIP preserves Unicode, resolves case-insensitive collisions and sanitizes path components', async () => {
  const files = ['résumé.pdf', 'RÉSUMÉ.pdf', 'résumé (2).pdf', 'CON.pdf', '../../scan.pdf']
    .map(name => ({ field: 'resumeFile', name, blob: new Blob(['pdf']) }));
  const bytes = Buffer.from(await (await createIntakeZip({ ...zipRecord, details: { lastName: '../Cruz/' } }, files)).arrayBuffer());
  expect(zipPaths(bytes).slice(0, files.length).map(path => path.split('/').at(-1))).toEqual([
    'résumé.pdf', 'RÉSUMÉ (2).pdf', 'résumé (2) (2).pdf', '_CON.pdf', '.._.._scan.pdf',
  ]);
  expect(zipPaths(bytes).slice(0, files.length).every(path => path.split('/').length === 3)).toBe(true);
  expect(intakeZipNames({ ...zipRecord, kind: 'proposal', details: {} }).filename).toBe('261220_Proposal_Submission-submissi.zip');
});

test.each(['proposal', 'application', 'partnership'] as const)('ZIP includes the exact simplified CSV for %s', async kind => {
  const record = { ...zipRecord, kind };
  const bytes = Buffer.from(await (await createIntakeZip(record, [])).arrayBuffer());
  const names = intakeZipNames(record);
  expect(zipPaths(bytes)).toEqual([`${names.folder}/${names.filename.replace(/\.zip$/, '.csv')}`]);
  const length = bytes.readUInt32LE(18);
  const start = 30 + bytes.readUInt16LE(26);
  expect(bytes.subarray(start, start + length).equals(Buffer.from(intakeCsv(record)))).toBe(true);
  expect(bytes.readUInt16LE(bytes.length - 12)).toBe(1);
});

test('proposal summaries keep the requested column order, localities, links and escaped CSV values', () => {
  const record: IntakeRecord = { ...zipRecord, kind: 'proposal', details: {
    principalDecisionMakers: [{ lastName: 'Cruz', firstName: 'Ana', email: 'ana@example.com' }, { lastName: 'Reyes', firstName: 'Ben', email: 'ben@example.com' }],
    businessEntity: 'Business', constructionBudget: '1M-3M', category: 'Shelter', typology: 'House', projectType: 'Renovation',
    clientAddress: { cityName: 'Makati', provinceName: 'Metro Manila', addressLine: 'Private' },
    projectAddress: { cityName: 'Quezon City', provinceName: 'Metro Manila', addressLine: 'Hidden street' },
    services: '=SUM(1,2)', scope: 'A "name", Inc.\nSecond line', additionalInfo: 'Excluded',
    documentDelivery: { mode: 'link', sharedFolderUrl: 'https://drive.google.com/drive/folders/example' },
  } };
  expect(proposalCells(record)).toEqual(['Cruz, Ana; Reyes, Ben', 'Business', '1M-3M', 'Shelter', 'Renovation', 'Quezon City, Metro Manila']);
  expect(simplifiedIntakeRecord(record)).toEqual({ datesubmitted: zipRecord.submittedAt,
    'entity type': 'Business', 'client address': 'Makati, Metro Manila', 'decision maker': 'Cruz, Ana; Reyes, Ben',
    email: 'ana@example.com; ben@example.com', 'project category': 'Shelter', 'project typology': 'House', 'project type': 'Renovation',
    services: '=SUM(1,2)', scope: 'A "name", Inc.\nSecond line', 'project address': 'Quezon City, Metro Manila',
    'construction budget': '1M-3M', files: 'https://drive.google.com/drive/folders/example',
  });
  const csv = intakeCsv(record);
  expect(csv).toContain(`"'=SUM(1,2)"`);
  expect(csv).toContain('"A ""name"", Inc.\nSecond line"');
  expect(csv).not.toContain('Hidden street');
  expect(csv).not.toContain('additionalInfo');
});

test('application and partnership summaries use only the requested fields', () => {
  const career: IntakeRecord = { ...zipRecord, details: { lastName: 'Cruz', firstName: 'Ana', department: 'design', structure: '[Architect]',
    applicantAddress: { cityName: 'Makati', provinceName: 'Metro Manila' }, contactNumber: '+639171234567', email: 'ana@example.com' } };
  expect(simplifiedIntakeRecord(career)).toEqual({ datesubmitted: career.submittedAt, name: 'Cruz, Ana', department: 'Design', role: 'Architect',
    'applicant address': 'Makati, Metro Manila', 'contact number': '+639171234567', email: 'ana@example.com', files: '' });
  const partner: IntakeRecord = { ...zipRecord, kind: 'partnership', details: { companyName: 'Studio', specialty: 'Engineering',
    addresses: [{ cityName: 'Pasig', provinceName: 'Metro Manila' }], contacts: [{ number: 'first' }, { number: 'second' }],
    emails: [{ email: 'first@example.com' }, { email: 'second@example.com' }], documentDelivery: { mode: 'upload', sharedFolderUrl: 'stale' } } };
  expect(simplifiedIntakeRecord(partner)).toEqual({ datesubmitted: partner.submittedAt, 'registered name': 'Studio', specialty: 'Engineering',
    'business address': 'Pasig, Metro Manila', contact: 'first', email: 'first@example.com', files: '' });
});


test('application columns use personal names, program and city/province for both intake kinds', () => {
  const base = { id: 'test', submittedAt: '2026-12-20T01:00:00Z', folderName: 'Application-test', files: [] };
  const career: IntakeRecord = { ...base, kind: 'application', title: 'Legacy name', secondary: 'managers', tertiary: '[Architect]', details: {
    firstName: 'Ana', lastName: 'Cruz', formType: 'studioRegulars',
    applicantAddress: { cityName: 'Quezon City', regionName: 'NCR', provinceName: 'Metro Manila', addressLine: 'Private street' },
  } };
  expect(applicationCells(career)).toEqual(['Cruz, Ana', 'Regular Programs', 'Managers', 'Architect', 'Quezon City, Metro Manila']);
  const partner: IntakeRecord = { ...base, kind: 'partnership', title: 'Business name', secondary: 'Old specialty', details: {
    firstName: 'Ben', lastName: 'Reyes', variant: 'consultant', specialty: 'Engineering',
    department: 'Must not appear', addresses: [{ cityName: 'Makati', regionName: 'NCR', provinceName: 'Metro Manila' }],
  } };
  expect(applicationCells(partner)).toEqual(['Reyes, Ben', 'Consultant', 'Engineering', 'Makati, Metro Manila']);
});
