// Runs the main script with fake Gmail and Telegram: node test/run_alert_test.js
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const props = { TELEGRAM_BOT_TOKEN: 't', TELEGRAM_CHAT_ID: '1', FORWARD_TO: 'me@example.com' };
const sent = [];
const message = {
  getId: () => 'mail-1',
  getDate: () => new Date(),
  getFrom: () => 'Placement Cell <placement@college.ac.in>',
  getSubject: () => 'Campus Recruitment Drive - Registration Deadline',
  getPlainBody: () => 'Company Name: Acme\nLast date to register: 5th January 2027',
  star() {},
  forward() { throw new Error('blocked by administrator'); }
};
const thread = { addLabel() {}, markImportant() {}, isInSpam: () => false };

const ctx = vm.createContext({
  console: { log() {}, warn() {}, error() {} },
  LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
  PropertiesService: {
    getScriptProperties: () => ({ getProperty: (k) => props[k] || null, setProperty: (k, v) => { props[k] = v; } })
  },
  Session: { getEffectiveUser: () => ({ getEmail: () => 'student@college.ac.in' }) },
  GmailApp: {
    search: () => [thread],
    getMessagesForThreads: () => [[message]],
    getUserLabelByName: (name) => name
  },
  UrlFetchApp: {
    fetch: (url, options) => { sent.push(JSON.parse(options.payload).text); return { getResponseCode: () => 200 }; }
  }
});
for (const file of ['Rules.gs', 'Classifier.gs', 'Code.gs']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), ctx);
}

ctx.processNewMail();
ctx.processNewMail();
assert.strictEqual(sent.filter((text) => text.includes('Acme')).length, 1, 'the same email must alert only once');
assert.strictEqual(sent.filter((text) => text.includes('Forwarding failed')).length, 1, 'the problem must be reported once');
console.log('PASS  a blocked forward does not repeat the alert');
