// Blank questions in the Answers tab are answered by the AI (checked like on a form); what it can't answer stays blank.
const fs = require('fs'), path = require('path'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'Code.gs'), 'utf8');
const rows = [['Question', 'Your answer', 'Waiting applications', 'First seen', 'Why this answer', 'Pattern'],
  ['How many years of Zendesk experience?', '', 'A-1', '', '', ''], ['What is your mother\'s maiden name?', '', 'A-2', '', '', '']];
const sheet = { getDataRange: () => ({ getValues: () => rows.map(x => x.slice()) }),
  getRange: (r, c) => ({ setValue: (v) => { rows[r - 1][c - 1] = v; } }), appendRow() {} };
const store = {};
const env = {
  SpreadsheetApp: { getActive: () => ({ getSheetByName: (n) => n === 'Answers' ? sheet : { appendRow() {} } }) },
  PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => store[k] || null, setProperty: (k, v) => { store[k] = v; } }) }
};
const api = new Function(...Object.keys(env), src + `
  cvAnswers_ = function (qs) { return { 'How many years of Zendesk experience?': 'Less than 1 year' }; };
  return { aiFillAnswers_ };`)(...Object.values(env));
assert.equal(api.aiFillAnswers_(), 1);
assert.equal(rows[1][1], 'Less than 1 year');
assert.match(rows[1][4], /AI/);
assert.equal(rows[2][1], '', 'a fact the AI cannot know stays blank');
assert.equal(api.aiFillAnswers_(), 0, 'once an hour');
console.log('AI answer-filling tests passed');
