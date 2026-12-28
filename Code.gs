/**
 * PLACEMENT EMAIL ALERT — main script (Gmail + Telegram plumbing).
 *
 * Functions you run by hand from the editor's function dropdown:
 *   getTelegramChatId   – after you message your bot, prints your chat ID
 *   setupCheck          – checks settings, sends a test Telegram + test email
 *   sendSampleAlert     – shows what a real alert looks like (fake sample email)
 *   dryRunLast7Days     – scores your last 7 days of mail, sends nothing (for tuning)
 *   installTrigger      – starts the automatic check every 5 minutes
 *   uninstall           – stops it
 *   processNewMail      – what the trigger runs; you can run it by hand too
 *
 * Secrets live in Project Settings → Script properties (never in this file):
 *   TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, FORWARD_TO
 */

var PROP_WATERMARK = 'LAST_CHECK_MS';
var PROP_ALERTED = 'ALERTED_IDS';
var PROP_WEEK_COUNT = 'ALERTS_THIS_WEEK';
var PROP_LAST_ERROR = 'LAST_ERROR_MS';

// ------------------------------------------------------------------ main loop

function processNewMail() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return; // previous run still going
  try {
    runCheck_();
  } catch (e) {
    reportError_(e);
    throw e;
  } finally {
    lock.releaseLock();
  }
}

function runCheck_() {
  var props = PropertiesService.getScriptProperties();
  var startedAt = Date.now();
  var last = Number(props.getProperty(PROP_WATERMARK)) ||
    (startedAt - SETTINGS.initialLookbackHours * 3600 * 1000);
  var since = last - SETTINGS.overlapMinutes * 60 * 1000;

  var me = Session.getEffectiveUser().getEmail().toLowerCase();
  var ctx = { instituteDomains: [me.split('@')[1]] };
  var alerted = loadAlerted_();

  var query = 'in:anywhere -in:sent -in:drafts -in:trash -in:chats after:' + Math.floor(since / 1000);
  var threads = GmailApp.search(query, 0, SETTINGS.maxThreadsPerRun);
  var messagesByThread = threads.length ? GmailApp.getMessagesForThreads(threads) : [];

  var nAlert = 0, nMaybe = 0;
  for (var t = 0; t < threads.length; t++) {
    var thread = threads[t];
    var msgs = messagesByThread[t];
    for (var i = 0; i < msgs.length; i++) {
      var msg = msgs[i];
      if (msg.getDate().getTime() < since) continue;
      var id = msg.getId();
      if (alerted.indexOf(id) >= 0) continue;
      if (msg.getFrom().toLowerCase().indexOf(me) >= 0) continue; // your own mail

      var email = { from: msg.getFrom(), subject: msg.getSubject(), body: msg.getPlainBody() || '' };
      var result = classifyEmail(email, ctx);

      if (result.decision === 'alert') {
        handleAlert_(msg, thread, email, result, me);
        alerted.push(id);
        saveAlerted_(alerted);
        nAlert++;
      } else if (result.decision === 'maybe') {
        thread.addLabel(getLabel_(SETTINGS.labelMaybe));
        if (SETTINGS.telegramForMaybe && SETTINGS.sendTelegram) {
          sendTelegram_('🤔 <b>Maybe placement-related</b> (score ' + result.score + ')\n' + esc_(email.subject), gmailLink_(msg, me), true);
          alerted.push(id);
          saveAlerted_(alerted);
        }
        nMaybe++;
      }
    }
  }

  props.setProperty(PROP_WATERMARK, String(startedAt));
  if (nAlert) props.setProperty(PROP_WEEK_COUNT, String((Number(props.getProperty(PROP_WEEK_COUNT)) || 0) + nAlert));
  console.log('Checked ' + threads.length + ' threads since ' + new Date(since) + ': ' + nAlert + ' alerts, ' + nMaybe + ' maybe.');
}

function handleAlert_(msg, thread, email, result, me) {
  var d = extractDetails(email);
  var wasSpam = false;

  thread.addLabel(getLabel_(SETTINGS.labelAlert));
  if (SETTINGS.markImportant) thread.markImportant();
  if (SETTINGS.starAlerted) msg.star();
  if (SETTINGS.rescueFromSpam) {
    try {
      if (thread.isInSpam()) { thread.moveToInbox(); wasSpam = true; }
    } catch (e) { console.warn('Could not move out of spam: ' + e); }
  }

  if (SETTINGS.sendTelegram) {
    sendTelegram_(formatAlert_(d, email, wasSpam), gmailLink_(msg, me), false);
  }
  if (SETTINGS.forwardToGmail) {
    var to = PropertiesService.getScriptProperties().getProperty('FORWARD_TO');
    if (to) {
      var subj = '[PLACEMENT] ' + d.category + (d.company ? ' | ' + d.company : '') + ' | ' + cleanSubject_(email.subject);
      // Telegram was already sent. If this error stopped the run, the same alert would be sent again every 5 minutes.
      try { msg.forward(to, { subject: subj.slice(0, 250) }); }
      catch (e) { reportError_(new Error('Forwarding failed: ' + e.message)); }
    }
  }
  console.log('ALERT (' + result.score + '): ' + email.subject + ' — ' + result.reasons.join('; '));
}

// ------------------------------------------------------------------ formatting

var CATEGORY_EMOJI = {
  'Shortlist': '🎯', 'Interview': '🗣️', 'Test / Assessment': '📝', 'Pre-Placement Talk': '🎤',
  'Registration / Deadline': '⏰', 'New Opening': '💼', 'Placement Notice': '📢'
};

function formatAlert_(d, email, wasSpam) {
  var sender = parseSender_(email.from);
  var lines = [];
  lines.push((CATEGORY_EMOJI[d.category] || '📢') + ' <b>' + esc_(d.category) + '</b> — placement email');
  lines.push('');
  lines.push('<b>Company:</b> ' + esc_(d.company || '— (see email)'));
  lines.push('<b>Role:</b> ' + esc_(d.role || '— (see email)'));
  lines.push('<b>Deadline:</b> ' + esc_(d.deadline || '— (none found)'));
  if (d.eventDate) lines.push('<b>Date:</b> ' + esc_(d.eventDate));
  if (d.ctc) lines.push('<b>CTC/Stipend:</b> ' + esc_(d.ctc));
  if (d.location) lines.push('<b>Location/Venue:</b> ' + esc_(d.location));
  lines.push('');
  lines.push('<b>Subject:</b> ' + esc_(email.subject));
  lines.push('<b>From:</b> ' + esc_(sender.name || sender.email));
  if (wasSpam) lines.push('⚠️ <b>This was in Spam</b> — moved to Inbox.');
  var snippet = (email.body || '').replace(/\s+/g, ' ').trim().slice(0, 300);
  if (snippet) lines.push('\n<i>' + esc_(snippet) + (email.body.length > 300 ? '…' : '') + '</i>');
  return lines.join('\n');
}

function esc_(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function gmailLink_(msg, me) {
  // authuser makes the link open in your INSTITUTE account even if you're also logged in to personal Gmail.
  return 'https://mail.google.com/mail/?authuser=' + encodeURIComponent(me) + '#all/' + msg.getId();
}

// ------------------------------------------------------------------ Telegram

function sendTelegram_(html, link, silent) {
  var p = PropertiesService.getScriptProperties();
  var token = p.getProperty('TELEGRAM_BOT_TOKEN');
  var chatId = p.getProperty('TELEGRAM_CHAT_ID');
  if (!token || !chatId) throw new Error('Set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in Project Settings → Script properties.');
  var payload = {
    chat_id: chatId,
    text: html.slice(0, 4000),
    parse_mode: 'HTML',
    disable_web_page_preview: true,
    disable_notification: !!silent
  };
  if (link) payload.reply_markup = { inline_keyboard: [[{ text: '📧 Open email', url: link }]] };
  var res = UrlFetchApp.fetch('https://api.telegram.org/bot' + token + '/sendMessage', {
    method: 'post', contentType: 'application/json', payload: JSON.stringify(payload), muteHttpExceptions: true
  });
  if (res.getResponseCode() !== 200) {
    throw new Error('Telegram error ' + res.getResponseCode() + ': ' + res.getContentText().slice(0, 300));
  }
}

/** Step 1 of Telegram setup: send any message to your bot first, then run this. */
function getTelegramChatId() {
  var token = PropertiesService.getScriptProperties().getProperty('TELEGRAM_BOT_TOKEN');
  if (!token) throw new Error('First add TELEGRAM_BOT_TOKEN in Project Settings → Script properties.');
  var res = UrlFetchApp.fetch('https://api.telegram.org/bot' + token + '/getUpdates', { muteHttpExceptions: true });
  var data = JSON.parse(res.getContentText());
  if (!data.ok) throw new Error('Telegram says: ' + res.getContentText());
  var seen = {};
  (data.result || []).forEach(function (u) {
    var m = u.message || u.edited_message || u.channel_post;
    if (m && m.chat && !seen[m.chat.id]) {
      seen[m.chat.id] = true;
      console.log('Chat ID: ' + m.chat.id + '   (' + (m.chat.first_name || m.chat.title || '') + ', type ' + m.chat.type + ')');
    }
  });
  if (!Object.keys(seen).length) console.log('No messages found. Open your bot in Telegram, press Start / send "hi", then run this again.');
}

// ------------------------------------------------------------------ setup + tests

function setupCheck() {
  var p = PropertiesService.getScriptProperties();
  var ok = true;
  ['TELEGRAM_BOT_TOKEN', 'TELEGRAM_CHAT_ID', 'FORWARD_TO'].forEach(function (k) {
    var present = !!p.getProperty(k);
    console.log((present ? '✅ ' : '❌ ') + k + (present ? ' is set' : ' is MISSING'));
    if (!present) ok = false;
  });
  console.log('Running as: ' + Session.getEffectiveUser().getEmail() + ' (institute domain auto-detected from this)');
  getLabel_(SETTINGS.labelAlert);
  getLabel_(SETTINGS.labelMaybe);
  console.log('✅ Gmail labels "' + SETTINGS.labelAlert + '" and "' + SETTINGS.labelMaybe + '" exist');
  if (SETTINGS.sendTelegram && p.getProperty('TELEGRAM_BOT_TOKEN') && p.getProperty('TELEGRAM_CHAT_ID')) {
    sendTelegram_('✅ <b>Placement alert is connected.</b>\nYou will get important placement emails here.', null, false);
    console.log('✅ Test Telegram message sent — check your phone');
  }
  if (SETTINGS.forwardToGmail && p.getProperty('FORWARD_TO')) {
    GmailApp.sendEmail(p.getProperty('FORWARD_TO'), '[PLACEMENT] Test — forwarding works',
      'This is a test from your placement email alert script.\n\nIn your personal Gmail, make a filter for subject "[PLACEMENT]" → Never send to Spam, Always mark as important, Star it.');
    console.log('✅ Test email sent to FORWARD_TO — check your personal Gmail');
  }
  var triggers = ScriptApp.getProjectTriggers().filter(function (t) { return t.getHandlerFunction() === 'processNewMail'; });
  console.log(triggers.length ? '✅ Automatic check is ON' : 'ℹ️ Automatic check is OFF — run installTrigger when ready');
  if (!ok) console.log('Fix the ❌ items above, then run setupCheck again.');
}

var SAMPLE_EMAIL = {
  from: 'Training & Placement Cell <placement@example-institute.ac.in>',
  subject: 'Acme Semiconductors - Campus Recruitment Drive for 2027 Batch (ECE/EEE)',
  body: 'Dear Students,\n\nAcme Semiconductors is visiting our campus for the 2027 batch.\n\n' +
    'Company Name: Acme Semiconductors Pvt. Ltd.\nJob Role: Analog Design Engineer (Full Time) + 6-month Internship\n' +
    'Eligible Branches: ECE, EEE\nEligibility Criteria: CGPA 7.0 and above, no active backlogs\nCTC: 14 LPA (Stipend 50,000/month during internship)\n' +
    'Job Location: Bengaluru\n\nInterested students must register on the Google Form below.\n' +
    'Last date to register: 28th December 2026, 11:59 PM\n\nhttps://forms.gle/example\n\nRegards,\nTraining & Placement Cell'
};

/** Sends an example alert built from a made-up email, so you can see the format. */
function sendSampleAlert() {
  var me = Session.getEffectiveUser().getEmail().toLowerCase();
  var result = classifyEmail(SAMPLE_EMAIL, { instituteDomains: ['example-institute.ac.in'] });
  var d = extractDetails(SAMPLE_EMAIL);
  console.log('Sample scored ' + result.score + ' → ' + result.decision + '\n' + result.reasons.join('\n'));
  console.log(JSON.stringify(d, null, 2));
  if (SETTINGS.sendTelegram) sendTelegram_('🧪 <i>SAMPLE — not a real email</i>\n\n' + formatAlert_(d, SAMPLE_EMAIL, false), 'https://mail.google.com/mail/?authuser=' + encodeURIComponent(me), false);
  console.log('Sample alert sent to Telegram.');
}

/** Scores the last 7 days of mail and logs the result. Sends nothing, labels nothing. */
function dryRunLast7Days() {
  var me = Session.getEffectiveUser().getEmail().toLowerCase();
  var ctx = { instituteDomains: [me.split('@')[1]] };
  var threads = GmailApp.search('in:anywhere -in:sent -in:drafts -in:trash -in:chats newer_than:7d', 0, 200);
  var msgsByThread = threads.length ? GmailApp.getMessagesForThreads(threads) : [];
  var rows = { alert: [], maybe: [], ignore: [], blocked: [] };
  msgsByThread.forEach(function (msgs) {
    var msg = msgs[msgs.length - 1];
    var email = { from: msg.getFrom(), subject: msg.getSubject(), body: msg.getPlainBody() || '' };
    var r = classifyEmail(email, ctx);
    rows[r.decision].push('[' + r.score + '] ' + email.subject + '  — ' + parseSender_(email.from).email + '\n      ' + r.reasons.join('; '));
  });
  ['alert', 'maybe', 'ignore', 'blocked'].forEach(function (k) {
    console.log('==== ' + k.toUpperCase() + ' (' + rows[k].length + ') ====\n' + (rows[k].join('\n') || '(none)'));
  });
}

function installTrigger() {
  uninstall();
  ScriptApp.newTrigger('processNewMail').timeBased().everyMinutes(5).create();
  if (SETTINGS.weeklyHeartbeat) {
    ScriptApp.newTrigger('weeklyHeartbeat').timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(9).create();
  }
  console.log('✅ Installed: checking every 5 minutes. Running the first check now...');
  processNewMail();
}

function uninstall() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (['processNewMail', 'weeklyHeartbeat'].indexOf(t.getHandlerFunction()) >= 0) ScriptApp.deleteTrigger(t);
  });
  console.log('Automatic checks removed.');
}

function weeklyHeartbeat() {
  var p = PropertiesService.getScriptProperties();
  var n = Number(p.getProperty(PROP_WEEK_COUNT)) || 0;
  sendTelegram_('✅ Placement alert is still running. ' + n + ' placement email' + (n === 1 ? '' : 's') + ' alerted in the last week.', null, true);
  p.setProperty(PROP_WEEK_COUNT, '0');
}

/** Forget the last-check time (next run looks back SETTINGS.initialLookbackHours). */
function resetWatermark() {
  PropertiesService.getScriptProperties().deleteProperty(PROP_WATERMARK);
  console.log('Watermark reset.');
}

// ------------------------------------------------------------------ helpers

var labelCache_ = {};
function getLabel_(name) {
  if (labelCache_[name]) return labelCache_[name];
  var parts = name.split('/');
  var label;
  for (var i = 1; i <= parts.length; i++) {
    var n = parts.slice(0, i).join('/');
    label = GmailApp.getUserLabelByName(n) || GmailApp.createLabel(n);
  }
  labelCache_[name] = label;
  return label;
}

function loadAlerted_() {
  try { return JSON.parse(PropertiesService.getScriptProperties().getProperty(PROP_ALERTED) || '[]'); }
  catch (e) { return []; }
}

function saveAlerted_(ids) {
  PropertiesService.getScriptProperties().setProperty(PROP_ALERTED, JSON.stringify(ids.slice(-300)));
}

function reportError_(e) {
  console.error(e && e.stack ? e.stack : e);
  var p = PropertiesService.getScriptProperties();
  var last = Number(p.getProperty(PROP_LAST_ERROR)) || 0;
  if (Date.now() - last < 6 * 3600 * 1000) return; // at most one error ping per 6 hours
  p.setProperty(PROP_LAST_ERROR, String(Date.now()));
  try {
    sendTelegram_('⚠️ <b>Placement alert script hit an error</b> and may be missing emails:\n<code>' + esc_(String(e && e.message || e).slice(0, 500)) + '</code>\nOpen script.google.com → Executions to see details.', null, false);
  } catch (ignored) { /* Telegram itself is broken; Google will also email the institute account. */ }
}
