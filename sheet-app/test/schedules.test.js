// Schedules: preparing every 15 minutes, searching every 4 hours, employers nightly; installed by themselves after an update.
const fs = require('fs'), path = require('path'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'Code.gs'), 'utf8');
const made = [], store = {}, logs = [];
const builder = (fn) => { const t = { fn }; const b = { timeBased: () => b, everyHours: (h) => { t.every = h + 'h'; return b; },
  everyMinutes: (m) => { t.every = m + 'm'; return b; }, atHour: (h) => { t.at = h; return b; }, nearMinute: () => b, everyDays: () => b,
  onWeekDay: () => b, forSpreadsheet: () => b, onEdit: () => b, create: () => { made.push(t); return t; } }; return b; };
const env = {
  ScriptApp: { getProjectTriggers: () => [{ old: true }], deleteTrigger: () => {}, newTrigger: builder, WeekDay: { TUESDAY: 2, FRIDAY: 5 } },
  SpreadsheetApp: { getActive: () => ({ getSheetByName: () => ({ appendRow: (r) => logs.push(r) }) }) },
  PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => store[k] || null, setProperty: (k, v) => { store[k] = v; } }) }
};
const api = new Function(...Object.keys(env), src + '\nreturn { installTriggers_ };')(...Object.values(env));
api.installTriggers_();
const by = (fn) => made.filter(t => t.fn === fn);
assert.equal(by('prepareNew')[0].every, '15m');
assert.equal(by('findJobs')[0].every, '4h');
assert.equal(by('nightlyEmployers')[0].at, 2);
assert.equal(by('housekeeping').length, 0, 'housekeeping now runs inside prepareNew');
assert(store.TRIGGERS_VERSION, 'version recorded so they are installed once per update');
console.log('schedules tests passed');
