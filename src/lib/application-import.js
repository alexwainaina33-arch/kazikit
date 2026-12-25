const MAX_BYTES = 1_000_000;
const MAX_ROWS = 500;
const STATUSES = new Set(['applied', 'interview', 'offer', 'rejected', 'ghosted']);
const HEADERS = {
  company: ['company', 'employer', 'organisation', 'organization'],
  role: ['role', 'job title', 'position', 'title'],
  applied_date: ['date applied', 'applied date', 'applied_date', 'date'],
  status: ['status', 'application status'],
  salary_offered: ['salary offered (kes)', 'salary offered', 'salary', 'salary_kes'],
  contact_name: ['contact person', 'contact name', 'recruiter', 'contact_name'],
  contact_phone: ['contact phone', 'phone', 'contact_phone'],
  contact_email: ['contact email', 'email', 'contact_email'],
  next_action: ['next action', 'next_action', 'action'],
  follow_up_date: ['follow-up date', 'follow up date', 'follow_up_date'],
  notes: ['notes', 'recruiter notes'],
};
const normalizeHeader = value => String(value ?? '').replace(/^\uFEFF/, '').trim().toLocaleLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
const isDate = value => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

export function parseApplicationCsv(source, existing = []) {
  const csv = String(source ?? '');
  if (new TextEncoder().encode(csv).length > MAX_BYTES) return { rows: [], errors: ['File exceeds the 1 MB import limit.'], duplicates: [], total: 0 };
  const matrix = [];
  let row = [], field = '', quoted = false;
  for (let i = 0; i < csv.length; i += 1) {
    const ch = csv[i];
    if (quoted) {
      if (ch === '"' && csv[i + 1] === '"') { field += '"'; i += 1; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"' && field.length === 0) quoted = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && csv[i + 1] === '\n') i += 1;
      row.push(field); field = '';
      if (row.some(value => value.trim())) matrix.push(row);
      row = [];
    } else field += ch;
  }
  if (quoted) return { rows: [], errors: ['CSV contains an unclosed quoted field.'], duplicates: [], total: 0 };
  row.push(field);
  if (row.some(value => value.trim())) matrix.push(row);
  if (matrix.length < 2) return { rows: [], errors: ['Add a header row and at least one application.'], duplicates: [], total: 0 };
  const headers = matrix[0].map(normalizeHeader);
  const mapping = {};
  for (const [key, aliases] of Object.entries(HEADERS)) {
    const index = headers.findIndex(header => aliases.includes(header));
    if (index >= 0) mapping[key] = index;
  }
  const errors = [];
  if (!('company' in mapping) || !('role' in mapping)) errors.push('CSV must include Company and Role columns.');
  const dataRows = matrix.slice(1);
  if (dataRows.length > MAX_ROWS) errors.push(`File contains ${dataRows.length} rows; the limit is ${MAX_ROWS}.`);
  const existingKeys = new Set(existing.map(app => duplicateKey(app)));
  const seen = new Set();
  const valid = [], duplicates = [];
  for (let i = 0; i < Math.min(dataRows.length, MAX_ROWS); i += 1) {
    const cells = dataRows[i];
    const get = key => mapping[key] === undefined ? '' : String(cells[mapping[key]] ?? '').trim();
    const item = {
      company: get('company'), role: get('role'),
      applied_date: get('applied_date') || new Date().toISOString().slice(0, 10),
      status: (get('status') || 'applied').toLocaleLowerCase(),
      salary_offered: get('salary_offered'), contact_name: get('contact_name'),
      contact_phone: get('contact_phone'), next_action: get('next_action'),
      notes: get('notes'),
      contact_email: get('contact_email'),
      follow_up_date: get('follow_up_date'),
    };
    const rowErrors = [];
    if (!item.company) rowErrors.push('Company is required');
    if (!item.role) rowErrors.push('Role is required');
    if (!isDate(item.applied_date)) rowErrors.push('Date applied must use YYYY-MM-DD');
    if (!STATUSES.has(item.status)) rowErrors.push('Status must be applied, interview, offer, rejected or ghosted');
    if (item.follow_up_date && !isDate(item.follow_up_date)) rowErrors.push('Follow-up date must use YYYY-MM-DD');
    if (item.contact_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(item.contact_email)) rowErrors.push('Contact email is invalid');
    if (item.company.length > 200 || item.role.length > 200 || item.notes.length > 5000) rowErrors.push('Company, role or notes exceed the allowed length');
    if (rowErrors.length) errors.push(`Row ${i + 2}: ${rowErrors.join('; ')}`);
    else {
      const key = duplicateKey(item);
      if (existingKeys.has(key) || seen.has(key)) duplicates.push({ row: i + 2, company: item.company, role: item.role });
      else { seen.add(key); valid.push(item); }
    }
  }
  return { rows: errors.length ? [] : valid, errors, duplicates, total: dataRows.length };
}

function duplicateKey(item) {
  return [item.company, item.role, item.applied_date].map(value => String(value ?? '').trim().toLocaleLowerCase()).join('|');
}

export const APPLICATION_IMPORT_LIMITS = { maxBytes: MAX_BYTES, maxRows: MAX_ROWS };
