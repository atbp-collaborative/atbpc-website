import type { SupabaseClient } from '@supabase/supabase-js';
import { getAdminClient } from '@/lib/supabase/admin';
import { careerSchema } from '@/lib/forms/career.schema';
import { partnerSchema } from '@/lib/forms/partner.schema';
import { proposalSchema } from '@/lib/forms/proposal.schema';
import { INTAKE_CONFIG, intakeRecord, type IntakeAttachment, type IntakeKind } from './intake';
import { IntakeValidationError } from './intake-submission';

const FILE_FIELDS: Record<IntakeKind, string[]> = {
  proposal: ['attachments', 'tctDocument', 'lotPlanDocument', 'dorDocument'],
  application: ['resumeFile', 'ojtRequirementsFile', 'moaFile', 'contractFile', 'enrolmentFormFile', 'schoolIdFile', 'clearanceFile', 'diplomaFile', 'prcIdFile', 'validIdFile', 'tinIdFile'],
  partnership: ['catalog', 'document', 'secRegistration', 'birRegistration', 'dtiRegistration', 'philgepsRegistration', 'prcLicense', 'ptrLicense'],
};

const normalized = (value: unknown) => String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');

async function selectedId(client: SupabaseClient, table: string, value: unknown, categoryId?: string): Promise<string> {
  let query = client.from(table).select('*');
  if (categoryId) query = query.eq('category_id', categoryId);
  const { data, error } = await query;
  if (error) throw error;
  const selected = normalized(value);
  const row = data?.find(item => {
    const title = item.role_title || item.title;
    const code = item.role_code || item.code;
    return [item.id, item.name, title, code ? `[${code}: ${title}]` : '']
      .some(candidate => candidate && normalized(candidate) === selected);
  });
  if (!row) throw new IntakeValidationError(`The selected ${table === 'roles' ? 'role' : table === 'project_categories' ? 'project category' : 'project typology'} is unavailable. Please select it again.`);
  return row.id;
}

export async function intakeRow(client: SupabaseClient, kind: IntakeKind, details: Record<string, unknown>, files: IntakeAttachment[]) {
  const d = details;
  const documents = Object.fromEntries(FILE_FIELDS[kind].filter(key => d[key] != null).map(key => [key, d[key]]));
  const common = { intake_details: d, intake_files: files, document_delivery: d.documentDelivery || {} };
  if (kind === 'proposal') {
    const category = await selectedId(client, 'project_categories', d.category);
    const typology = await selectedId(client, 'project_typologies', d.typology, category);
    return { ...common, business_entity: d.businessEntity, business_name: d.businessName || null,
      client_address: d.clientAddress, landline: d.landline || null,
      principal_decision_makers: d.principalDecisionMakers, authorized_representatives: d.authorizedRepresentatives || [],
      category_id: category, typology_id: typology, project_type: d.projectType,
      services: d.services || '', scope: d.scope || '', property_area_type: d.propertyAreaType,
      property_area_size: d.propertyAreaSize, project_site_address: d.projectAddress, coordinates: d.mapCoordinates || null,
      construction_budget: d.constructionBudget, target_date: d.targetDate || null,
      superstitions: d.superstitions || null, has_project_manager: d.hasProjectManager, additional_info: d.additionalInfo || null, documents };
  }
  if (kind === 'application') {
    const role = await selectedId(client, 'roles', d.structure);
    return { ...common, program_type: d.formType || 'internship', department: d.department,
      role_applied_id: role, role_applied_title: d.structure, job_description: d.jobDescription || null,
      first_name: d.firstName, pseudonym: d.pseudonym || null, middle_name: d.middleName || null,
      last_name: d.lastName, pronouns: d.pronoun || null, titles: d.titles || null,
      email: d.email, contact_number: d.contactNumber, address: d.applicantAddress,
      facebook_url: d.facebook || null, instagram_url: d.instagram || null, portfolio_link: d.portfolioLink || null,
      cover_video_link: d.coverVideoLink || null, resume_file_url: files.find(file => file.field === 'resumeFile')?.path || null,
      emergency_contact: d.emergencyContactPerson, academic_contacts: d.facultyContacts || {}, attached_documents: documents };
  }
  return { ...common, variant: d.variant, company_name: d.companyName,
    category_or_specialty: (d.variant === 'supplier' ? d.category : d.specialty) || null, intent_message: d.message,
    representative_first_name: d.firstName, representative_pseudonym: d.pseudonym || null,
    representative_middle_name: d.middleName || null, representative_last_name: d.lastName,
    representative_pronouns: d.pronoun || null, representative_titles: d.titles || null,
    addresses: d.addresses, contacts: d.contacts, emails: d.emails, website_url: d.websiteLink || null,
    facebook_url: d.facebook || null, instagram_url: d.instagram || null, license_link: d.licenseLink || null,
    registration_documents: documents };
}

export async function storeIntakeSubmission(kind: IntakeKind, input: Record<string, unknown>) {
  // Proposal reference attachments use the historical serialized-file schema.
  // Convert only for validation; stored JSON contains metadata, never file bytes.
  if (kind === 'proposal' && Array.isArray(input.attachments)) {
    input = { ...input, attachments: await Promise.all(input.attachments.map(async file => file instanceof File
      ? { name: file.name, size: file.size, type: file.type, content: `data:${file.type};base64,${Buffer.from(await file.arrayBuffer()).toString('base64')}` }
      : file)) };
  }
  const parsed = (kind === 'proposal' ? proposalSchema : kind === 'application' ? careerSchema : partnerSchema).parse(input);
  const client = getAdminClient();
  const id = crypto.randomUUID();
  const config = INTAKE_CONFIG[kind];
  const files: IntakeAttachment[] = [];
  const uploads: { path: string; bytes: Uint8Array; type: string }[] = [];
  async function metadata(value: unknown, field: string): Promise<unknown> {
    let bytes: Uint8Array | undefined;
    let name = '', type = '';
    if (value instanceof File) {
      bytes = new Uint8Array(await value.arrayBuffer()); name = value.name; type = 'application/pdf';
    } else if (value && typeof value === 'object' && 'content' in value && typeof value.content === 'string') {
      const file = value as { name: string; content: string };
      bytes = Buffer.from(file.content.split(',')[1], 'base64'); name = file.name; type = 'application/pdf';
    }
    if (bytes) {
      if (!FILE_FIELDS[kind].includes(field)) throw new IntakeValidationError('Unexpected document field.');
      const path = `${id}/${uploads.length}-${crypto.randomUUID()}.pdf`;
      const file = { field, name, size: bytes.byteLength, type, path };
      files.push(file); uploads.push({ path, bytes, type });
      return file;
    }
    if (Array.isArray(value)) return Promise.all(value.map(item => metadata(item, field)));
    if (value && typeof value === 'object') return Object.fromEntries(await Promise.all(
      Object.entries(value).map(async ([key, nested]) => [key, await metadata(nested, key)])));
    return value;
  }
  const details = await metadata(parsed, '') as Record<string, unknown>;
  const row = await intakeRow(client, kind, details, files);
  const uploaded: string[] = [];
  try {
    for (const upload of uploads) {
      const { error } = await client.storage.from(config.bucket).upload(upload.path, upload.bytes, { contentType: upload.type, upsert: false });
      if (error) throw error;
      uploaded.push(upload.path);
    }
    const { error } = await client.from(config.table).insert({ ...row, id });
    if (error) throw error;
    return { id };
  } catch (error) {
    if (uploaded.length) {
      const cleanup = await client.storage.from(config.bucket).remove(uploaded);
      if (cleanup.error) console.error('[intake upload cleanup]', cleanup.error);
    }
    throw error;
  }
}

/** Render pre-migration records too, using their normalized business columns. */
export function intakeFromRow(kind: IntakeKind, row: Record<string, any>) {
  const d = row.intake_details && Object.keys(row.intake_details).length ? row.intake_details : kind === 'proposal' ? {
    businessEntity: row.business_entity, businessName: row.business_name, clientAddress: row.client_address,
    landline: row.landline, principalDecisionMakers: row.principal_decision_makers, authorizedRepresentatives: row.authorized_representatives,
    category: row.category?.name || row.category_id, typology: row.typology?.name || row.typology_id,
    projectType: row.project_type, services: row.services, scope: row.scope, propertyAreaType: row.property_area_type,
    propertyAreaSize: row.property_area_size, projectAddress: row.project_site_address, mapCoordinates: row.coordinates,
    constructionBudget: row.construction_budget, targetDate: row.target_date, superstitions: row.superstitions,
    hasProjectManager: row.has_project_manager, additionalInfo: row.additional_info, ...row.documents,
  } : kind === 'application' ? {
    formType: row.program_type, department: row.department, structure: row.role_applied_title, jobDescription: row.job_description,
    firstName: row.first_name, pseudonym: row.pseudonym, middleName: row.middle_name, lastName: row.last_name,
    pronoun: row.pronouns, titles: row.titles, email: row.email, contactNumber: row.contact_number, applicantAddress: row.address,
    facebook: row.facebook_url, instagram: row.instagram_url, portfolioLink: row.portfolio_link, coverVideoLink: row.cover_video_link,
    emergencyContactPerson: row.emergency_contact, facultyContacts: row.academic_contacts, ...row.attached_documents,
  } : {
    variant: row.variant, companyName: row.company_name, category: row.variant === 'supplier' ? row.category_or_specialty : '',
    specialty: row.variant !== 'supplier' ? row.category_or_specialty : '', message: row.intent_message,
    firstName: row.representative_first_name, pseudonym: row.representative_pseudonym, middleName: row.representative_middle_name,
    lastName: row.representative_last_name, pronoun: row.representative_pronouns, titles: row.representative_titles,
    addresses: row.addresses, contacts: row.contacts, emails: row.emails, websiteLink: row.website_url,
    facebook: row.facebook_url, instagram: row.instagram_url, licenseLink: row.license_link,
    profileLink: row.profile_link, mapLink: row.map_link, ...row.registration_documents,
  };
  return { ...intakeRecord(kind, row.id, row.created_at, { ...d,
    documentDelivery: d.documentDelivery || row.document_delivery }, row.intake_files || []),
    downloadedAt: row.files_downloaded_at, purgedAt: row.files_purged_at,
    purgeStartedAt: row.files_purge_started_at };
}
