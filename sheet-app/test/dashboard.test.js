// Dashboard numbers and follow-ups due (sent 7-21 days ago, no reply).
const fs = require('fs'), path = require('path'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'Code.gs'), 'utf8');
const days = (n) => new Date(Date.now() - n * 86400e3);
const APP = ['App ID', 'Job ID', 'Employer', 'Title', 'Status', 'Decision', 'Response', 'Updated', 'Applied on'];
const apps = [APP,
  ['A1', 'J1', 'Acme', 'Virtual Assistant', 'SUBMITTED', 'AUTO-APPROVED', '', days(0), days(0)],
  ['A2', 'J2', 'Beta', 'Executive Assistant', 'SUBMITTED', 'APPLIED MYSELF', 'INTERVIEW', days(3), days(3)],
  ['A3', 'J3', 'Gamma', 'Operations Coordinator', 'SUBMITTED', 'AUTO-APPROVED', '', days(9), days(9)],
  ['A4', 'J4', 'Delta', 'Customer Support', 'NEEDS YOU', 'AUTO-APPROVED', '', days(1), '']];
const JOB = ['Job ID', 'Found', 'ATS', 'Title match'];
const jobs = [JOB, ['J1', days(0), 'greenhouse', 'exact: Virtual Assistant'], ['J2', days(3), 'workable', 'exact: Executive Assistant'],
  ['J3', days(9), 'greenhouse', 'similar: Operations Coordinator'], ['J4', days(1), 'other', 'exact: Customer Support Specialist']];
const tab = (rows) => ({ getDataRange: () => ({ getValues: () => rows.map(x => x.slice()) }) });
let written = null;
const dash = { clearContents() {}, getRange: (r, c, nr, nc) => ({ setValue() { return { setFontWeight() {} }; }, setValues: (v) => { written = v; } }) };
const env = {
  SpreadsheetApp: { getActive: () => ({ getSheetByName: (n) => ({ Applications: tab(apps), Jobs: tab(jobs), Dashboard: dash })[n] }) },
  PropertiesService: { getScriptProperties: () => ({ getProperty: () => null }) },
  Utilities: { formatDate: () => '2026-12-03' }, Session: { getScriptTimeZone: () => 'UTC' }
};
const api = new Function(...Object.keys(env), src + '\nreturn { dashboard_, followUps_ };')(...Object.values(env));
assert.deepEqual(api.followUps_().map(r => r[0]), ['A3'], 'sent 9 days ago, no reply');
api.dashboard_();
const val = (label) => (written.find(r => r[0] === label) || [])[1];
assert.equal(val('SENT automatically'), 1);
assert.equal(val('Sent by you'), 0);
assert.equal(val('Sent'), 3);
assert.equal(val('Interview / assessment'), 1);
assert.equal(val('Reply rate (interview or better)'), '33%');
assert(written.some(r => r[0] === 'greenhouse' && r[2] === 2), 'sent by job site');
console.log('dashboard tests passed');
