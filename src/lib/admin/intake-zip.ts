import type { IntakeRecord } from './intake';
import { intakeCsv } from './intake-export';

export type IntakeFile = { field: string; name: string; blob: Blob };

const DOCUMENT_FOLDERS: Record<string, string> = {
  attachments: 'References', tctDocument: 'TCT-OCT-CCT', lotPlanDocument: 'Lot Plan', dorDocument: 'Deed of Restrictions',
  resumeFile: 'Resume', ojtRequirementsFile: 'OJT Requirements', moaFile: 'Memorandum of Agreement',
  contractFile: 'Contract', enrolmentFormFile: 'Enrolment Form', schoolIdFile: 'School ID',
  clearanceFile: 'Clearance', diplomaFile: 'Diploma', prcIdFile: 'PRC', validIdFile: 'Valid ID', tinIdFile: 'TIN',
  catalog: 'Catalog', document: 'Supporting Documents', secRegistration: 'SEC Registration',
  birRegistration: 'BIR Registration', dtiRegistration: 'DTI Registration', philgepsRegistration: 'PhilGEPS Registration',
  prcLicense: 'PRC', ptrLicense: 'PTR',
};

function safeComponent(value: string): string {
  const safe = value.replace(/[\\/\x00-\x1f:*?"<>|]/g, '_').trim().replace(/[. ]+$/, '') || 'Unnamed';
  return /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)/i.test(safe) ? `_${safe}` : safe;
}

export function intakeZipNames(record: IntakeRecord): { filename: string; folder: string } {
  const types: Record<string, string> = {
    studioRegulars: 'StudioRegular', internship: 'Internship', apprenticeship: 'Apprenticeship',
    builder: 'Builder', consultant: 'Consultant', supplier: 'Supplier',
  };
  const type = record.kind === 'proposal' ? 'Proposal'
    : types[String(record.kind === 'application' ? record.details.formType || 'internship' : record.details.variant)]
      || (record.kind === 'application' ? 'Application' : 'Partnership');
  const makers = record.details.principalDecisionMakers;
  const surname = record.kind === 'proposal' && Array.isArray(makers) ? makers[0]?.lastName : record.details.lastName;
  const name = safeComponent(typeof surname === 'string' && surname.trim() ? surname : `Submission-${record.id.slice(0, 8)}`);
  const parts = new Intl.DateTimeFormat('en-PH', {
    timeZone: 'Asia/Manila', year: '2-digit', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date(record.submittedAt));
  const date = ['year', 'month', 'day'].map(type => parts.find(part => part.type === type)!.value).join('');
  return { filename: `${date}_${type}_${name}.zip`, folder: `${date} ${type} ${name}` };
}

// ZIP store method: preserves original bytes without recompressing uploaded PDFs.
export async function createIntakeZip(record: IntakeRecord, files: IntakeFile[]): Promise<Blob> {
  const { folder, filename } = intakeZipNames(record);
  const entries = files.map(file => {
    const label = DOCUMENT_FOLDERS[file.field] || file.field.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ');
    return { name: file.name, blob: file.blob, directory: safeComponent(label) };
  });
  entries.push({ name: filename.replace(/\.zip$/, '.csv'), blob: new Blob([intakeCsv(record)], { type: 'text/csv;charset=utf-8' }), directory: '' });
  const usedPaths = new Set<string>();
  const parts: BlobPart[] = [];
  const directory: BlobPart[] = [];
  let offset = 0;
  let directorySize = 0;
  for (const file of entries) {
    const prefix = `${folder}/${file.directory ? `${file.directory}/` : ''}`;
    const original = safeComponent(file.name);
    const dot = original.lastIndexOf('.');
    const stem = dot > 0 ? original.slice(0, dot) : original;
    const extension = dot > 0 ? original.slice(dot) : '';
    let path = `${prefix}${original}`;
    let suffix = 2;
    while (usedPaths.has(path.toLowerCase())) path = `${prefix}${stem} (${suffix++})${extension}`;
    usedPaths.add(path.toLowerCase());
    const name = new TextEncoder().encode(path);
    const bytes = new Uint8Array(await file.blob.arrayBuffer());
    let crc = 0xffffffff;
    for (const byte of bytes) {
      crc ^= byte;
      for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
    crc = (crc ^ 0xffffffff) >>> 0;
    const header = new Uint8Array(30 + name.length);
    const view = new DataView(header.buffer);
    view.setUint32(0, 0x04034b50, true);
    view.setUint16(4, 20, true);
    view.setUint16(6, 0x0800, true);
    view.setUint16(12, 33, true);
    view.setUint32(14, crc, true);
    view.setUint32(18, bytes.length, true);
    view.setUint32(22, bytes.length, true);
    view.setUint16(26, name.length, true);
    header.set(name, 30);
    const central = new Uint8Array(46 + name.length);
    const entry = new DataView(central.buffer);
    entry.setUint32(0, 0x02014b50, true);
    entry.setUint16(4, 20, true);
    central.set(header.subarray(4, 30), 6);
    entry.setUint32(42, offset, true);
    central.set(name, 46);
    parts.push(header, bytes);
    directory.push(central);
    offset += header.length + bytes.length;
    directorySize += central.length;
  }
  const end = new Uint8Array(22);
  const view = new DataView(end.buffer);
  view.setUint32(0, 0x06054b50, true);
  view.setUint16(8, entries.length, true);
  view.setUint16(10, entries.length, true);
  view.setUint32(12, directorySize, true);
  view.setUint32(16, offset, true);
  return new Blob([...parts, ...directory, end], { type: 'application/zip' });
}
