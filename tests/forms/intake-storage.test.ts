import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { intakeFormData, saveIntakeRecord, readIntakeRecords } from '@/lib/admin/intake-client';
import { parseIntakeSubmission } from '@/lib/admin/intake-submission';
import { storeIntakeSubmission, intakeFromRow } from '@/lib/admin/intake-server';
import { INTAKE_CONFIG } from '@/lib/admin/intake';

const db = vi.hoisted(() => ({
  insert: vi.fn(), upload: vi.fn(), remove: vi.fn(), from: vi.fn(),
}));
vi.mock('@/lib/supabase/admin', () => ({ getAdminClient: () => ({
  from: db.from,
  storage: { from: () => ({ upload: db.upload, remove: db.remove }) },
}) }));

beforeEach(() => {
  db.insert.mockResolvedValue({ error: null });
  db.upload.mockResolvedValue({ error: null });
  db.remove.mockResolvedValue({ error: null });
  db.from.mockImplementation((table: string) => ({
    insert: db.insert,
    select: () => {
      const result = { data: table === 'roles' ? [{ id: 'role-1', role_code: 'APP-ALE', role_title: 'Architect' }]
        : table === 'project_categories' ? [{ id: 'shelter', name: 'Shelter' }]
        : [{ id: 'tiny-living', name: 'Tiny Living' }], error: null };
      return { ...Promise.resolve(result), then: Promise.resolve(result).then.bind(Promise.resolve(result)), eq: () => Promise.resolve(result) };
    },
  }));
});
afterEach(() => { vi.clearAllMocks(); vi.unstubAllGlobals(); });

const address = { country: 'Albania', regionName: 'Tirana', provinceName: 'Tirana', cityName: 'Tirana', barangayName: 'Central', addressLine: '123 Example Street' };
const person = { firstName: 'Ana', lastName: 'Cruz', email: 'ana@example.com', contactNo: '09171234567' };
const delivery = { mode: 'link', sharedFolderUrl: 'https://drive.google.com/drive/folders/example', folderNames: {
  tctDocument: 'Title', lotPlanDocument: 'Plans', dorDocument: 'Restrictions', resumeFile: 'Resume',
} };
const proposal = () => ({ businessEntity: 'Private Entity', clientAddress: address, principalDecisionMakers: [person],
  category: 'Shelter', typology: 'Tiny Living', projectType: 'New Structure', propertyAreaType: 'tla', propertyAreaSize: '100',
  projectAddress: address, constructionBudget: '1M-3M', targetDate: '2027-01-01', hasProjectManager: 'No', documentDelivery: delivery });
const application = () => ({ formType: 'apprenticeship', department: 'designers', structure: '[APP-ALE: Architect]',
  firstName: 'Ana', lastName: 'Cruz', applicantAddress: address, contactNumber: '09171234567', email: 'ana@example.com',
  emergencyContactPerson: { name: 'Ben Cruz', relationship: 'Brother', number: '09171234568', email: '', sameAsApplicant: true }, documentDelivery: delivery });
const partnership = (variant: string) => ({ variant, companyName: 'Example Studio', category: 'Finishes', specialty: 'Construction',
  message: 'Please consider our partnership.', licenseLink: 'License 123', firstName: 'Ana', lastName: 'Cruz',
  addresses: [{ ...address, type: 'Head office' }], emails: [{ email: 'ana@example.com', description: 'Office' }],
  contacts: [{ number: '09171234567', description: 'Office' }], documentDelivery: {
    ...delivery, folderNames: { catalog: 'Catalog', document: 'Company', secRegistration: 'SEC', birRegistration: 'BIR', dtiRegistration: 'DTI', philgepsRegistration: 'PhilGEPS', prcLicense: 'PRC', ptrLicense: 'PTR' },
  } });
async function pdf() {
  const document = await PDFDocument.create(); document.addPage();
  return new File([Buffer.from(await document.save())], 'title.pdf', { type: 'application/pdf' });
}
async function roundtrip(data: Record<string, unknown>) {
  return parseIntakeSubmission(new Request('http://localhost/api/intake/proposal', { method: 'POST', body: await intakeFormData(data) }));
}

describe('Supabase intake persistence', () => {
  it('maps proposal labels to foreign keys and preserves shared-folder details', async () => {
    await storeIntakeSubmission('proposal', proposal());
    const row = db.insert.mock.calls[0][0];
    expect(row).toMatchObject({ category_id: 'shelter', typology_id: 'tiny-living', services: '', scope: '',
      document_delivery: delivery, intake_files: [] });
    expect(row.intake_details).toMatchObject({ category: 'Shelter', typology: 'Tiny Living' });
    expect(db.upload).not.toHaveBeenCalled();
  });
  it('stores apprenticeship applications without optional pseudonyms/pronouns', async () => {
    await storeIntakeSubmission('application', application());
    expect(db.insert.mock.calls[0][0]).toMatchObject({ program_type: 'apprenticeship', role_applied_id: 'role-1',
      pseudonym: null, pronouns: null, academic_contacts: {}, document_delivery: delivery });
  });
  it('stores studio regular applications with their program-specific fields and document folders', async () => {
    await storeIntakeSubmission('application', { ...application(), formType: 'studioRegulars', structure: 'Architect',
      pseudonym: 'Ana', pronoun: 'She/her', portfolioLink: 'https://example.com/portfolio', coverVideoLink: 'https://example.com/video',
      documentDelivery: { ...delivery, folderNames: { resumeFile: 'Resume', validIdFile: 'Valid ID', tinIdFile: 'TIN' } } });
    expect(db.insert.mock.calls[0][0]).toMatchObject({ program_type: 'studioRegulars', role_applied_id: 'role-1',
      portfolio_link: 'https://example.com/portfolio', cover_video_link: 'https://example.com/video' });
  });
  for (const variant of ['builder', 'consultant', 'supplier']) {
    it(`stores the ${variant} variant in the existing partner table`, async () => {
      await storeIntakeSubmission('partnership', partnership(variant));
      expect(db.from).toHaveBeenCalledWith('partner_applications');
      expect(db.insert.mock.calls[0][0]).toMatchObject({ variant, company_name: 'Example Studio',
        representative_pseudonym: null, category_or_specialty: variant === 'supplier' ? 'Finishes' : 'Construction' });
    });
  }
  it('stores uploaded bytes privately and only file metadata in database JSON', async () => {
    const file = await pdf();
    const input = await roundtrip({ ...proposal(), documentDelivery: { mode: 'upload' },
      attachments: [file], tctDocument: file, lotPlanDocument: file, dorDocument: file });
    await storeIntakeSubmission('proposal', input);
    const row = db.insert.mock.calls[0][0];
    expect(db.upload).toHaveBeenCalledTimes(4);
    expect(Buffer.from(db.upload.mock.calls[0][1])).toEqual(Buffer.from(await file.arrayBuffer()));
    expect(row.intake_files).toHaveLength(4);
    expect(row.intake_files[0].path).toMatch(new RegExp(`^${row.id}/`));
    expect(JSON.stringify(row)).not.toContain('base64');
    expect(row.intake_details.tctDocument).toMatchObject({ name: 'title.pdf', size: file.size });
    expect(INTAKE_CONFIG.proposal.bucket).toBe('proposal-documents');
  });
  it('cleans up uploaded files when the database rejects a submission', async () => {
    db.insert.mockResolvedValue({ error: new Error('Database unavailable') });
    const file = await pdf();
    await expect(storeIntakeSubmission('proposal', await roundtrip({ ...proposal(), documentDelivery: { mode: 'upload' },
      tctDocument: file, lotPlanDocument: file, dorDocument: file }))).rejects.toThrow('Database unavailable');
    expect(db.remove).toHaveBeenCalledWith(db.upload.mock.calls.map(call => call[0]));
  });
  it('cleans up earlier uploads when a later upload fails, without inserting a row', async () => {
    db.upload.mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({ error: new Error('Storage unavailable') });
    const file = await pdf();
    await expect(storeIntakeSubmission('proposal', await roundtrip({ ...proposal(), documentDelivery: { mode: 'upload' },
      tctDocument: file, lotPlanDocument: file, dorDocument: file }))).rejects.toThrow('Storage unavailable');
    expect(db.insert).not.toHaveBeenCalled();
    expect(db.remove).toHaveBeenCalledWith([db.upload.mock.calls[0][0]]);
  });
  it('rejects an unknown category before uploading anything', async () => {
    await expect(storeIntakeSubmission('proposal', { ...proposal(), category: 'Unknown' })).rejects.toThrow('category');
    expect(db.upload).not.toHaveBeenCalled(); expect(db.insert).not.toHaveBeenCalled();
  });
  it('renders existing normalized database records without a snapshot', () => {
    const record = intakeFromRow('application', { id: 'existing', created_at: '2026-12-20T00:00:00Z',
      first_name: 'Ana', last_name: 'Cruz', program_type: 'apprenticeship', role_applied_title: 'Architect',
      department: 'designers', address, intake_details: {}, intake_files: [] });
    expect(record).toMatchObject({ title: 'Cruz, Ana', details: { firstName: 'Ana', formType: 'apprenticeship', structure: 'Architect' } });
  });
});

describe('public submission boundary', () => {
  it('roundtrips a PDF as real multipart bytes', async () => {
    const file = await pdf();
    const data = await roundtrip({ title: 'Example', document: file });
    expect(data.document).toBeInstanceOf(File);
    expect(await (data.document as File).arrayBuffer()).toEqual(await file.arrayBuffer());
  });
  it('rejects invalid PDFs and forged file metadata', async () => {
    await expect(roundtrip({ document: new File(['not a PDF'], 'bad.pdf') })).rejects.toThrow('valid PDF');
    const body = new FormData(); body.set('data', JSON.stringify({ document: { name: 'fake.pdf', type: 'application/pdf', size: 1 } }));
    await expect(parseIntakeSubmission(new Request('http://localhost', { method: 'POST', body }))).rejects.toThrow('actual document');
  });
  it('rejects oversized uploads on both sides of the request', async () => {
    const large = new File([new Uint8Array(4 * 1024 * 1024 + 1)], 'large.pdf');
    await expect(intakeFormData({ document: large })).rejects.toThrow('4 MB');
    const body = new FormData(); body.set('data', JSON.stringify({ document: { __intakeFile: 'file-0' } })); body.set('file-0', large);
    await expect(parseIntakeSubmission(new Request('http://localhost', { method: 'POST', body }))).rejects.toThrow('4 MB');
  });
  it('rejects duplicate file references and unreferenced uploads', async () => {
    const file = await pdf();
    const body = new FormData(); body.set('data', JSON.stringify({ document: { __intakeFile: 'file-0' }, another: { __intakeFile: 'file-0' } })); body.set('file-0', file);
    await expect(parseIntakeSubmission(new Request('http://localhost', { method: 'POST', body }))).rejects.toThrow('reference');
    const other = new FormData(); other.set('data', '{}'); other.set('file-0', file);
    await expect(parseIntakeSubmission(new Request('http://localhost', { method: 'POST', body: other }))).rejects.toThrow('Unexpected');
  });
  it('propagates submission failures instead of reporting success', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: 'Storage unavailable' }), { status: 503 })));
    await expect(saveIntakeRecord('application', { firstName: 'Ana' })).rejects.toThrow('Storage unavailable');
  });
  it('loads remote admin records and surfaces authorization failures', async () => {
    const request = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ records: [{ id: 'remote' }] })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: 'Authentication required' }), { status: 401 }));
    vi.stubGlobal('fetch', request);
    expect(await readIntakeRecords('proposal')).toEqual([{ id: 'remote' }]);
    expect(request).toHaveBeenCalledWith('/api/admin/intake/proposal', { cache: 'no-store' });
    await expect(readIntakeRecords('proposal')).rejects.toThrow('Authentication required');
  });
});
