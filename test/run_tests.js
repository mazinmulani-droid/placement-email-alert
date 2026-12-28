// Local test for the filter rules — no Google account needed.
// Run:  node test/run_tests.js        (from the placement_email_alert folder)
// Loads Rules.gs + Classifier.gs exactly as Apps Script would and checks sample emails.

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const ctx = vm.createContext({ console });
for (const f of ['Rules.gs', 'Classifier.gs']) {
  vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
}
const samples = require('./samples.js');
const INSTITUTE = { instituteDomains: ['example-institute.ac.in'] };

let pass = 0, fail = 0;
for (const s of samples) {
  const r = ctx.classifyEmail(s.email, INSTITUTE);
  const d = ctx.extractDetails(s.email);
  const okDecision = s.expect.includes(r.decision);
  const okFields = Object.entries(s.fields || {}).every(([k, v]) => (d[k] || '').toLowerCase().includes(v.toLowerCase()));
  const ok = okDecision && okFields;
  ok ? pass++ : fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  [${String(r.score).padStart(3)}] ${r.decision.padEnd(7)} ${s.name}`);
  if (!ok || process.argv.includes('-v')) {
    console.log('       reasons: ' + r.reasons.join('; '));
    console.log('       details: ' + JSON.stringify(d));
    if (!okDecision) console.log('       expected decision: ' + s.expect.join(' or '));
    if (!okFields) console.log('       expected fields: ' + JSON.stringify(s.fields));
  }
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
