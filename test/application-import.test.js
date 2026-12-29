import test from 'node:test';
import assert from 'node:assert/strict';
import { APPLICATION_IMPORT_LIMITS, parseApplicationCsv } from '../src/lib/application-import.js';

test('parses quoted commas, escaped quotes and embedded newlines', () => {
  const csv = 'Company,Role,Date applied,Status,Notes\r\n"Acme, Ltd","Finance ""Analyst""",2026-12-20,interview,"First line\nSecond line"';
  const result = parseApplicationCsv(csv);
  assert.deepEqual(result.errors, []);
  assert.equal(result.rows.length, 1);
  assert.equal(result.rows[0].company, 'Acme, Ltd');
  assert.equal(result.rows[0].role, 'Finance "Analyst"');
  assert.equal(result.rows[0].notes, 'First line\nSecond line');
  assert.equal(result.rows[0].status, 'interview');
});

test('requires company and role and validates dates, status and email', () => {
  const result = parseApplicationCsv('Company,Role,Date applied,Status,Contact email\nAcme,,2026-02-30,unknown,not-an-email');
  assert.equal(result.rows.length, 0);
  assert.equal(result.errors.length, 1);
  assert.match(result.errors[0], /Role is required/);
  assert.match(result.errors[0], /Date applied/);
  assert.match(result.errors[0], /Status/);
  assert.match(result.errors[0], /email/);
});

test('detects duplicates against existing records and within the file', () => {
  const csv = 'Company,Role,Date applied\nAcme,Accountant,2026-12-20\nNewCo,Analyst,2026-12-21\nnewco,analyst,2026-12-21';
  const result = parseApplicationCsv(csv, [{ company: 'Acme', role: 'Accountant', applied_date: '2026-12-20' }]);
  assert.deepEqual(result.errors, []);
  assert.equal(result.rows.length, 1);
  assert.equal(result.rows[0].company, 'NewCo');
  assert.equal(result.duplicates.length, 2);
});

test('blocks the entire import when any row is invalid', () => {
  const result = parseApplicationCsv('Company,Role\nValid Co,Accountant\n,Analyst');
  assert.equal(result.rows.length, 0);
  assert.equal(result.errors.length, 1);
  assert.match(result.errors[0], /Row 3/);
});

test('rejects unclosed quotes, missing records and oversized files', () => {
  assert.match(parseApplicationCsv('Company,Role\n"Acme,Accountant').errors[0], /unclosed/);
  assert.match(parseApplicationCsv('Company,Role').errors[0], /at least one/);
  assert.match(parseApplicationCsv('x'.repeat(APPLICATION_IMPORT_LIMITS.maxBytes + 1)).errors[0], /1 MB/);
});

test('enforces the maximum row count', () => {
  const csv = 'Company,Role\n' + Array.from({ length: APPLICATION_IMPORT_LIMITS.maxRows + 1 }, (_, i) => `Co${i},Role`).join('\n');
  const result = parseApplicationCsv(csv);
  assert.equal(result.errors.length, 1);
  assert.match(result.errors[0], /limit is 500/);
});
