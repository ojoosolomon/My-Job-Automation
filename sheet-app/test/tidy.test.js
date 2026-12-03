// Tidy tabs: leftovers removed, system tabs hidden, front tabs in order, Answers shown only while a question waits.
const fs = require('fs'), path = require('path'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'Code.gs'), 'utf8');
const tabs = {}, order = [], removed = [];
const mk = (name, rows) => { const sh = { name, rows: rows || [], hidden: false, hiddenCols: [],
  getLastRow: () => sh.rows.length, getLastColumn: () => (sh.rows[0] || []).length,
  getRange: (r, c, nr, nc) => ({ getValues: () => sh.rows.slice(r - 1, r - 1 + (nr || 1)).map(x => x.slice(c - 1, c - 1 + (nc || 1))),
    setFormula() {}, setValue() { return { setFontWeight() {} }; }, setValues() { return { setFontWeight() {} }; }, setFontWeight() {} }),
  getDataRange: () => ({ getValues: () => sh.rows.map(x => x.slice()) }),
  hideSheet() { sh.hidden = true; }, showSheet() { sh.hidden = false; }, hideColumns(c) { sh.hiddenCols.push(c); }, appendRow(r) { sh.rows.push(r); } };
  tabs[name] = sh; order.push(name); return sh; };
mk('Sheet1', []); mk('Cannot apply', [['x']]); mk('Pipeline', [['x']]); mk('Applied before', [['Employer', 'Job URL', 'Applied on']]);
mk('Profile', [['Field', 'Value']]); mk('Companies', [['Name']]); mk('Jobs', [['Job ID', 'Found', 'Employer', 'Title', 'Description']]);
mk('Applications', [['App ID', 'Status', 'Package hash']]); mk('Inbox', [['Message ID']]); mk('Log', [['Time', 'Event', 'Details']]);
mk('Answers', [['Question', 'Your answer', 'Waiting applications'], ['Q1', 'Yes', '']]); mk('Dashboard', [['x']]);
const ss = { getSheetByName: (n) => tabs[n] || null, getSheets: () => order.map(n => tabs[n]),
  deleteSheet: (sh) => { removed.push(sh.name); delete tabs[sh.name]; order.splice(order.indexOf(sh.name), 1); },
  insertSheet: (n) => mk(n, []), setActiveSheet: (sh) => { ss.active = sh; },
  moveActiveSheet: (i) => { order.splice(order.indexOf(ss.active.name), 1); order.splice(i - 1, 0, ss.active.name); } };
const env = { SpreadsheetApp: { getActive: () => ss }, PropertiesService: { getScriptProperties: () => ({ getProperty: () => null, setProperty() {} }) },
  Utilities: { formatDate: () => '' }, Session: { getScriptTimeZone: () => 'UTC' } };
const api = new Function(...Object.keys(env), src + '\nreturn { tidySheet_ };')(...Object.values(env));
api.tidySheet_();
assert.deepEqual(removed.sort(), ['Applied before', 'Cannot apply', 'Pipeline', 'Sheet1']);
assert(tabs['Needs your attention'], 'the attention tab exists');
assert.deepEqual(order.slice(0, 6), ['Needs your attention', 'Applications', 'Jobs', 'Dashboard', 'Profile', 'Log']);
assert(tabs.Companies.hidden && tabs.Inbox.hidden && tabs.Answers.hidden, 'system tabs hidden; Answers hidden (nothing waits)');
assert(tabs.Jobs.hiddenCols.includes(5) && tabs.Applications.hiddenCols.includes(3), 'technical columns hidden');
console.log('tidy tests passed');
