// Runs the Sheet's real job search (Code.gs) against the live job sites, with an in-memory Sheet, and reports where the
// time goes and why jobs are or are not listed. Sheet calls are charged Apps Script's typical cost on a virtual clock,
// so the search's own time limits behave as they do in Google. Usage: node sheet-app/diag/search-diag.js
const fs = require('fs'), path = require('path'), cp = require('child_process'), crypto = require('crypto');
const src = fs.readFileSync(path.join(__dirname, '..', 'Code.gs'), 'utf8');

// ---- virtual clock: real time + the time Google's Sheet calls would have taken
let extraMs = 0;
const RealDate = Date;
class VDate extends RealDate {
  constructor(...a) { if (a.length) super(...a); else super(RealDate.now() + extraMs); }
  static now() { return RealDate.now() + extraMs; }
}
const COST = { read: 40, readPerRow: 0.4, write: 80, append: 150, del: 250, sort: 600 };
const ops = {}; const charge = (k, ms) => { ops[k] = (ops[k] || 0) + 1; extraMs += ms; };

// ---- in-memory spreadsheet
function makeSheet(name) {
  const rows = [];
  const width = () => rows.reduce((m, r) => Math.max(m, r.length), 0);
  const pad = (r, c) => { while (rows.length < r) rows.push([]); while (rows[r - 1].length < c) rows[r - 1].push(''); };
  const sh = {
    name, rows, hidden: false,
    getName: () => name, getLastRow: () => rows.length, getLastColumn: () => width(), getMaxRows: () => Math.max(1000, rows.length),
    getMaxColumns: () => Math.max(26, width()),
    appendRow: (v) => { charge('appendRow', COST.append); rows.push(v.slice()); return sh; },
    deleteRow: (n) => { charge('deleteRow', COST.del); rows.splice(n - 1, 1); },
    deleteRows: (n, k) => { charge('deleteRow', COST.del); rows.splice(n - 1, k); },
    getDataRange: () => sh.getRange(1, 1, Math.max(1, rows.length), Math.max(1, width())),
    getRange: (r, c, nr, nc) => {
      if (typeof r === 'string') { r = 1; c = 1; }
      nr = nr || 1; nc = nc || 1;
      let px; const rg = {
        getValues: () => { charge('read', COST.read + nr * COST.readPerRow);
          const out = []; for (let i = 0; i < nr; i++) { const src = rows[r - 1 + i] || []; const x = []; for (let j = 0; j < nc; j++) x.push(src[c - 1 + j] === undefined ? '' : src[c - 1 + j]); out.push(x); } return out; },
        getValue: () => { charge('read', COST.read); return ((rows[r - 1] || [])[c - 1]) ?? ''; },
        getDisplayValues: () => rg.getValues().map(x => x.map(String)),
        setValues: (v) => { charge('write', COST.write); v.forEach((x, i) => { pad(r + i, c - 1 + x.length); x.forEach((y, j) => { rows[r - 1 + i][c - 1 + j] = y; }); }); return px; },
        setValue: (v) => { charge('write', COST.write); pad(r, c); rows[r - 1][c - 1] = v; return px; },
        clearContent: () => { charge('write', COST.write); for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) if (rows[r - 1 + i]) rows[r - 1 + i][c - 1 + j] = ''; return px; },
        sort: (o) => { charge('sort', COST.sort); const part = rows.slice(r - 1, r - 1 + nr); const k = (o.column || o) - 1;
          part.sort((a, b) => { const x = Number(a[k]) || 0, y = Number(b[k]) || 0; return o.ascending === false ? y - x : x - y; }); rows.splice(r - 1, nr, ...part); return px; },
      };
      return (px = new Proxy(rg, { get: (t, p) => (p in t ? t[p] : () => px) }));
    },
    hideSheet: () => { sh.hidden = true; }, showSheet: () => { sh.hidden = false; }, isSheetHidden: () => sh.hidden,
  };
  return new Proxy(sh, { get: (t, p) => (p in t ? t[p] : () => sh) });
}
const sheets = {};
const ss = new Proxy({
  getSheetByName: (n) => sheets[n] || null,
  insertSheet: (n) => (sheets[n] = makeSheet(n)),
  getSheets: () => Object.values(sheets),
  getId: () => 'diag', getUrl: () => 'https://docs.google.com/spreadsheets/d/diag',
}, { get: (t, p) => (p in t ? t[p] : () => ss) });

// ---- the profile: job titles only (no personal details), a short neutral CV summary for the fit score
const TITLES = (process.env.DIAG_TITLES || [
  'Virtual Assistant', 'Executive Assistant', 'Administrative Assistant', 'Personal Assistant', 'Operations Coordinator',
  'Operations Associate', 'Operations Specialist', 'Remote Operations Manager', 'Project Coordinator', 'Office Manager',
  'Customer Support Specialist', 'Customer Service Representative', 'Customer Success Associate', 'Community Manager',
  'Community Moderator', 'Data Annotator', 'AI Trainer', 'AI Data Trainer', 'Data Entry Specialist', 'Data Labeler',
  'Finance Assistant', 'Bookkeeper', 'Accounts Assistant', 'Credit Analyst', 'Loan Officer', 'Recruiting Coordinator',
  'Scheduling Coordinator', 'Chief of Staff', 'Business Operations Associate', 'Content Moderator'].join('\n'));
const CV = 'Operations and executive support professional. Virtual assistant, calendar and email management, scheduling, ' +
  'customer support, CRM records, documentation, workflow coordination, project coordination, data entry, bookkeeping, ' +
  'QuickBooks, reporting, community management, remote operations.';
sheets.Profile = makeSheet('Profile');
sheets.Profile.rows.push(['Field', 'Value'], ['target_titles', TITLES], ['cv_text', CV], ['location', 'Abuja, FCT, Nigeria'],
  ['max_job_age_hours', process.env.DIAG_MAX_AGE || '168']);
sheets.Log = makeSheet('Log'); sheets.Log.rows.push(['Time', 'Event', 'Details']);

// ---- network: real requests, timed
const net = [];
function runFetch(reqs) {
  const out = cp.execFileSync(process.execPath, [path.join(__dirname, 'fetch-child.js')], { input: JSON.stringify(reqs), maxBuffer: 1 << 30 });
  return JSON.parse(out.toString());
}
function response(req, r) {
  net.push({ host: (req.url.split('/')[2] || '?'), url: req.url, ms: r.ms, code: r.code || 0, error: r.error || '', bytes: (r.body || '').length });
  if (r.error && !req.muteHttpExceptions) throw new Error('Address unavailable: ' + req.url + ' (' + r.error + ')');
  return { getResponseCode: () => r.code || 0, getContentText: () => r.body || '', getHeaders: () => r.headers || {},
    getAllHeaders: () => r.headers || {}, getBlob: () => ({ getBytes: () => Buffer.from(r.body || '') }) };
}
const UrlFetchApp = {
  fetch: (url, o) => { const req = Object.assign({ url }, o || {}); return response(req, runFetch([req])[0]); },
  fetchAll: (list) => { const reqs = list.map(x => typeof x === 'string' ? { url: x } : x); const res = runFetch(reqs); return res.map((r, i) => response(reqs[i], r)); },
};

// ---- small XML reader for RSS/Atom feeds (what XmlService does for the search)
function parseXml(text) {
  text = text.replace(/<\?[\s\S]*?\?>/g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/<!DOCTYPE[^>]*>/gi, '');
  const root = { name: '#doc', children: [], attrs: {}, text: '' }, stack = [root];
  const re = /<!\[CDATA\[([\s\S]*?)\]\]>|<(\/?)([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  let m;
  const dec = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&');
  while ((m = re.exec(text))) {
    const top = stack[stack.length - 1];
    if (m[1] !== undefined) top.text += m[1];
    else if (m[6] !== undefined) top.text += dec(m[6]);
    else if (m[2]) { if (stack.length > 1) stack.pop(); }
    else {
      const attrs = {}; (m[4] || '').replace(/([\w:.-]+)\s*=\s*("([^"]*)"|'([^']*)')/g, (_, k, __, a, b) => { attrs[k] = dec(a ?? b); });
      const el = { name: m[3].replace(/^.*:/, ''), children: [], attrs, text: '' };
      top.children.push(el); if (!m[5]) stack.push(el);
    }
  }
  const wrap = (el) => ({
    getChild: (n) => { const c = el.children.find(x => x.name === n); return c ? wrap(c) : null; },
    getChildren: (n) => el.children.filter(x => !n || x.name === n).map(wrap),
    getChildText: (n) => { const c = el.children.find(x => x.name === n); return c ? c.text.trim() : null; },
    getText: () => el.text, getNamespace: () => null, getName: () => el.name,
    getAttribute: (n) => (n in el.attrs ? { getValue: () => el.attrs[n] } : null),
  });
  return { getRootElement: () => wrap(root.children[0] || root) };
}

const store = { MAX_AGE_HOURS: process.env.DIAG_MAX_AGE || '168', MIN_FIT: process.env.DIAG_MIN_FIT || '60', AUTO_ONLY: 'off' };
const env = {
  SpreadsheetApp: { getActive: () => ss, getActiveSpreadsheet: () => ss, getUi: () => { throw new Error('no UI in the test'); },
    newDataValidation: () => new Proxy({}, { get: (t, p) => () => t }) , flush() {} },
  PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => store[k] ?? null, setProperty: (k, v) => { store[k] = String(v); },
    deleteProperty: (k) => { delete store[k]; }, getProperties: () => Object.assign({}, store) }) },
  UrlFetchApp,
  Utilities: {
    computeDigest: (a, t) => Array.from(crypto.createHash('sha256').update(Buffer.isBuffer(t) || Array.isArray(t) ? Buffer.from(t) : String(t)).digest()).map(b => b > 127 ? b - 256 : b),
    DigestAlgorithm: {}, Charset: {}, sleep: () => {}, getUuid: () => crypto.randomUUID(),
    base64Encode: (b) => Buffer.from(b).toString('base64'), base64Decode: (s) => Array.from(Buffer.from(s, 'base64')),
    formatDate: (d, tz, f) => new RealDate(d).toISOString().slice(0, 16).replace('T', ' '),
    newBlob: (s) => ({ getDataAsString: () => String(s), getBytes: () => Buffer.from(String(s)) }),
  },
  Session: { getScriptTimeZone: () => 'Africa/Lagos', getActiveUser: () => ({ getEmail: () => '' }), getEffectiveUser: () => ({ getEmail: () => '' }) },
  ScriptApp: { getProjectTriggers: () => [], deleteTrigger() {}, newTrigger: () => new Proxy({}, { get: (t, p) => () => new Proxy({}, { get: (t2, p2) => () => t2 }) }), getService: () => ({ getUrl: () => '' }) },
  XmlService: { parse: parseXml },
  LockService: { getScriptLock: () => ({ tryLock: () => true, waitLock() {}, releaseLock() {} }) },
  CacheService: { getScriptCache: () => ({ get: () => null, put() {} }) },
  MailApp: { sendEmail() {}, getRemainingDailyQuota: () => 100 }, GmailApp: {}, DriveApp: {}, ContentService: {}, HtmlService: {},
  console: { log() {}, error() {}, warn() {} }, Date: VDate,
};
const api = new Function(...Object.keys(env), src + '\nreturn { findJobs: findJobs, findEmployers_: findEmployers_, ensureSheet_: ensureSheet_, JOB_COLS: JOB_COLS, COMPANY_COLS: COMPANY_COLS, TAB: TAB };')(...Object.values(env));
api.ensureSheet_(api.TAB.JOBS, api.JOB_COLS);
api.ensureSheet_(api.TAB.COMPANIES, api.COMPANY_COLS);
['Applications', 'Removed jobs'].forEach(n => { sheets[n] = makeSheet(n); });
sheets.Applications.rows.push(['App ID', 'Job ID', 'Employer', 'Title', 'Job URL', 'Status']);
sheets['Removed jobs'].rows.push(['Job URL', 'Key', 'Employer', 'Title', 'Removed on', 'Reason']);

// the nightly employer look-up first (it fills Companies with employers' job boards, as in the real Sheet)
for (let i = 0; i < Number(process.env.DIAG_EMPLOYER_RUNS || 3); i++) {
  const logStart = sheets.Log.rows.length, t0 = RealDate.now();
  try { api.findEmployers_(300); } catch (e) { console.log('employer look-up error: ' + e.message); }
  console.log(`employer look-up ${i + 1}: ${((RealDate.now() - t0) / 1000).toFixed(0)} s; ` + sheets.Log.rows.slice(logStart).map(r => r[1] + ': ' + r[2]).join(' | ').slice(0, 600));
}
extraMs = 0;
const runs = Number(process.env.DIAG_RUNS || 4);
for (let i = 0; i < runs; i++) {
  const logStart = sheets.Log.rows.length, t0 = VDate.now(), real0 = RealDate.now(), extra0 = extraMs, n0 = net.length;
  let err = '';
  try { api.findJobs(); } catch (e) { err = e.stack || e.message; }
  const total = (VDate.now() - t0) / 1000;
  console.log(`\n=== search run ${i + 1}: ${total.toFixed(0)} s as Google would count it (network and code ${((RealDate.now() - real0) / 1000).toFixed(0)} s, Sheet calls ${((extraMs - extra0) / 1000).toFixed(0)} s)` +
    `${total > 360 ? '  ** OVER GOOGLE\'S 6 MINUTES **' : ''}`);
  if (err) console.log('ERROR: ' + err.split('\n').slice(0, 4).join(' | '));
  sheets.Log.rows.slice(logStart).forEach(r => console.log('  ' + r[1] + ': ' + String(r[2])));
  const mine = net.slice(n0), slow = {};
  mine.forEach(x => { slow[x.host] = slow[x.host] || { n: 0, ms: 0, err: 0 }; slow[x.host].n++; slow[x.host].ms += x.ms; if (x.error || x.code >= 400) slow[x.host].err++; });
  console.log('  requests: ' + mine.length + '; slowest hosts (total s / requests / failed): ' + Object.entries(slow).sort((a, b) => b[1].ms - a[1].ms).slice(0, 12)
    .map(([h, v]) => `${h} ${(v.ms / 1000).toFixed(1)}/${v.n}/${v.err}`).join(', '));
  if (store.FIND_OFFSET === '0' && !/left for the next run/.test(sheets.Log.rows.slice(logStart).map(r => r[2]).join(' '))) { console.log('  (all sources searched)'); break; }
}
console.log('\nSheet calls: ' + JSON.stringify(ops));
const J = sheets.Jobs.rows, h = J[0], c = (n) => h.indexOf(n);
console.log(`\n=== Jobs listed: ${J.length - 1}`);
J.slice(1).forEach(r => console.log(`  ${r[c('Fit score')]}% | ${r[c('Employer')]} | ${r[c('Title')]} | ${r[c('Location')]} | open: ${r[c('Open to Nigeria')]} | ${r[c('ATS')]} | posted ${String(r[c('Posted')]).slice(0, 16)} | ${r[c('Source')]} | ${r[c('Apply URL')]}`));
const C = sheets.Companies.rows;
const bad = C.slice(1).filter(r => /not found|HTTP|error/i.test(String(r[4])));
console.log(`\n=== Sources: ${C.length - 1}; with problems: ${bad.length}`);
bad.slice(0, 60).forEach(r => console.log('  ' + r[0] + ' (' + r[1] + ':' + r[2] + '): ' + r[4]));
