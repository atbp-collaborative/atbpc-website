import { expect, test } from 'vitest';
import { createIntakeZip } from '../../src/lib/admin/intake-files';
import { applicationCells, intakeCsv, proposalCells } from '../../src/lib/admin/intake-export';
import type { IntakeRecord } from '../../src/lib/admin/intake-local';

test('ZIP retains bytes, unique safe paths, UTF-8 names and valid directory offsets', async () => {
  const zip = await createIntakeZip([
    { field: 'attachments', name: '../plan.pdf', blob: new Blob(['123456789']) },
    { field: 'attachments', name: '../plan.pdf', blob: new Blob(['other']) },
  ]);
  const bytes = Buffer.from(await zip.arrayBuffer());
  const end = bytes.length - 22;
  expect(bytes.readUInt32LE(end)).toBe(0x06054b50);
  expect(bytes.readUInt16LE(end + 10)).toBe(2);
  const central = bytes.readUInt32LE(end + 16);
  expect(bytes.readUInt32LE(central)).toBe(0x02014b50);
  expect(bytes.readUInt32LE(central + 16)).toBe(0xcbf43926);
  expect(bytes.readUInt32LE(central + 42)).toBe(0);
  const nameSize = bytes.readUInt16LE(26);
  expect(bytes.subarray(30, 30 + nameSize).toString()).toBe('attachments/1-.._plan.pdf');
  expect(bytes.subarray(30 + nameSize, 30 + nameSize + 9).toString()).toBe('123456789');
  const next = central + 46 + nameSize;
  const offset = bytes.readUInt32LE(next + 42);
  expect(bytes.readUInt32LE(offset)).toBe(0x04034b50);
  expect(bytes.readUInt16LE(offset + 6)).toBe(0x0800);
  expect(central + bytes.readUInt32LE(end + 12)).toBe(end);
});

test('proposal columns use decision makers and locality; CSV includes nested fields and escapes input', () => {
  const record = { details: {
    principalDecisionMakers: [{ lastName: 'Cruz', firstName: 'Ana' }, { lastName: 'Reyes', firstName: 'Ben' }],
    businessEntity: 'Business', constructionBudget: '1M-3M', category: 'Shelter', projectType: 'Renovation',
    projectAddress: { cityName: 'Quezon City', provinceName: 'Metro Manila', addressLine: 'Hidden street' },
    additionalInfo: '=SUM(1,2)', businessName: 'A "name", Inc.\nSecond line',
  }, files: [] } as unknown as IntakeRecord;
  expect(proposalCells(record)).toEqual(['Cruz, Ana; Reyes, Ben', 'Business', '1M-3M', 'Shelter', 'Renovation', 'Quezon City, Metro Manila']);
  const csv = intakeCsv(record);
  expect(csv).toContain('details.principalDecisionMakers.0.lastName');
  expect(csv).toContain('"\'=SUM(1,2)"');
  expect(csv).toContain('"A ""name"", Inc.\nSecond line"');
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
