/**
 * PLACEMENT EMAIL ALERT — classifier + detail extraction.
 * Pure JavaScript (no Gmail calls), so it can be unit-tested on a laptop with Node.
 * You normally do not need to edit this file: change Rules.gs instead.
 */

var MONTHS_RE = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
var TIME_CORE_RE = '\\d{1,2}(?:[:.]\\d{2})?\\s*(?:am|pm|a\\.m\\.|p\\.m\\.|hrs|hours|noon|midnight)';
var TIME_RE = '(?:\\s*(?:,|at|by|before|till|until|upto|up to|-)?\\s*' + TIME_CORE_RE + ')';
var DATE_RE = '(?:' +
  '\\d{1,2}(?:st|nd|rd|th)?[\\s\\-/.,]*' + MONTHS_RE + '\\.?(?:[\\s\\-/.,]*\\d{4})?' +          // 28th Dec 2026
  '|' + MONTHS_RE + '\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s*\\d{4})?' +                       // Dec 28, 2026
  '|\\d{1,2}[/\\-.]\\d{1,2}[/\\-.]\\d{2,4}' +                                                    // 28/12/2026
  '|today|tomorrow|tonight' +
  ')';
var DATE_TIME_RE = '(?:' + TIME_CORE_RE + '\\s*(?:,|on)?\\s*' + DATE_RE + '|' + DATE_RE + TIME_RE + '?)';

function escapeRegex_(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Whole-word, case-insensitive matcher for a keyword or phrase. */
function keywordRegex_(kw) {
  var body = escapeRegex_(kw.trim()).replace(/\s+/g, '\\s+');
  var pre = /^\w/.test(kw.trim()) ? '\\b' : '';
  var post = /\w$/.test(kw.trim()) ? '\\b' : '';
  return new RegExp(pre + body + post, 'i');
}

var keywordCache_ = {};
function matches_(text, kw) {
  if (!keywordCache_[kw]) keywordCache_[kw] = keywordRegex_(kw);
  return keywordCache_[kw].test(text);
}

/** "Name <a@b.com>" -> { name, email, domain } */
function parseSender_(from) {
  from = from || '';
  var m = from.match(/<([^>]+)>/);
  var email = (m ? m[1] : from).trim().toLowerCase();
  var name = m ? from.slice(0, m.index).replace(/["']/g, '').trim() : '';
  var domain = email.indexOf('@') >= 0 ? email.split('@')[1] : '';
  return { name: name, email: email, domain: domain };
}

function domainMatches_(domain, list) {
  domain = (domain || '').toLowerCase();
  for (var i = 0; i < list.length; i++) {
    var d = String(list[i]).toLowerCase().replace(/^@/, '');
    if (domain === d || domain.slice(-(d.length + 1)) === '.' + d) return d;
  }
  return null;
}

/**
 * Score one email.
 * @param {{from:string, subject:string, body:string}} email
 * @param {{instituteDomains?:string[]}} ctx
 * @return {{score:number, decision:string, reasons:string[]}}
 *   decision is 'alert' | 'maybe' | 'ignore' | 'blocked'
 */
function classifyEmail(email, ctx) {
  ctx = ctx || {};
  var subject = cleanSubject_(email.subject || '');
  var body = (email.body || '').slice(0, 8000);
  var sender = parseSender_(email.from);
  var instituteDomains = (RULES.instituteDomains && RULES.instituteDomains.length)
    ? RULES.instituteDomains : (ctx.instituteDomains || []);
  var reasons = [];
  var score = 0;

  // ---- sender rules
  var trustedList = RULES.trustedSenders.map(function (s) { return s.toLowerCase(); });
  var isTrusted = trustedList.indexOf(sender.email) >= 0 || !!domainMatches_(sender.domain, RULES.trustedDomains);
  if (isTrusted) {
    score += 8;
    reasons.push('+8 trusted sender (' + sender.email + ')');
  } else {
    var blockedList = RULES.blockedSenders.map(function (s) { return s.toLowerCase(); });
    var blockedDomain = domainMatches_(sender.domain, RULES.blockedDomains);
    if (blockedList.indexOf(sender.email) >= 0 || blockedDomain) {
      return { score: 0, decision: 'blocked', reasons: ['blocked sender/domain (' + (blockedDomain || sender.email) + ')'] };
    }
    if (domainMatches_(sender.domain, instituteDomains)) {
      var who = sender.email.split('@')[0] + ' ' + sender.name;
      var looksPlacement = RULES.placementSenderPatterns.some(function (p) { return new RegExp(p, 'i').test(who); });
      if (looksPlacement) {
        score += 6;
        reasons.push('+6 institute placement-cell sender (' + sender.email + ')');
      } else {
        score += 1;
        reasons.push('+1 institute sender');
      }
    }
  }

  // ---- keywords
  RULES.strongKeywords.forEach(function (kw) {
    if (matches_(subject, kw)) { score += 4; reasons.push('+4 subject "' + kw + '"'); }
    else if (matches_(body, kw)) { score += 2; reasons.push('+2 body "' + kw + '"'); }
  });

  var medium = 0, mediumHits = [];
  RULES.mediumKeywords.forEach(function (kw) {
    if (matches_(subject, kw) || matches_(body, kw)) { medium += 1; mediumHits.push(kw); }
  });
  if (medium) {
    var m = Math.min(medium, 4);
    score += m;
    reasons.push('+' + m + ' medium (' + mediumHits.slice(0, 6).join(', ') + (mediumHits.length > 6 ? ', ...' : '') + ')');
  }

  var negative = 0, negHits = [];
  RULES.negativeKeywords.forEach(function (kw) {
    if (matches_(subject, kw)) { negative += 4; negHits.push(kw + '[subject]'); }
    else if (matches_(body, kw)) { negative += 2; negHits.push(kw); }
  });
  if (negative) {
    var n = Math.min(negative, 8);
    score -= n;
    reasons.push('-' + n + ' promo/noise (' + negHits.join(', ') + ')');
  }

  // ---- profile boosts
  var all = subject + '\n' + body;
  var batchHit = RULES.myBatchYears.some(function (y) {
    return new RegExp('(batch|passing|pass[\\s-]?out|graduat\\w*|class of|year)\\W{0,3}(\\w+\\W+){0,2}' + y + '|' + y + '\\W{0,3}(\\w+\\W+){0,2}(batch|passing|pass[\\s-]?out|graduat)', 'i').test(all);
  });
  if (batchHit) { score += 2; reasons.push('+2 mentions your batch'); }
  if (RULES.myBranches.some(function (b) { return matches_(all, b); })) { score += 1; reasons.push('+1 mentions your branch'); }

  var decision = score >= SETTINGS.alertThreshold ? 'alert' : score >= SETTINGS.maybeThreshold ? 'maybe' : 'ignore';
  return { score: score, decision: decision, reasons: reasons };
}

/** Strip Re:/Fwd:/[tags]/Reminder: prefixes. */
function cleanSubject_(s) {
  var prev;
  s = (s || '').trim();
  do {
    prev = s;
    s = s.replace(/^\s*(re|fw|fwd|reminder|urgent|important|imp|gentle reminder|attention|update)\s*[:\-–|!]+\s*/i, '');
  } while (s !== prev);
  return s;
}

/** Find "Label: value" lines. */
function extractField_(text, labels) {
  for (var i = 0; i < labels.length; i++) {
    var re = new RegExp('(?:^|\\n)[\\s*•\\-–>\\d.)]*' + escapeRegex_(labels[i]).replace(/\s+/g, '\\s+') + '\\s*(?:\\([^)]*\\))?\\s*[:\\-–=]+\\s*([^\\n]{2,160})', 'i');
    var m = text.match(re);
    if (m) {
      var v = m[1].replace(/\*+/g, '').replace(/\s+/g, ' ').trim();
      if (v && !/^[:\-–\s]*$/.test(v)) return v.length > 100 ? v.slice(0, 97) + '...' : v;
    }
  }
  return '';
}

/** Company name from the subject line, e.g. "Acme Corp - Campus Recruitment 2027". */
var PLACEMENT_WORDS_RE = /^(?:campus|on[- ]campus|off[- ]campus|pool|placement|recruitment|hiring|internship|summer|full[- ]time|pre[- ]placement|ppt|online|test|assessment|interview|shortlist\w*|registration|drive|job|new|opening|opportunit\w*|notice|reminder|schedule|result\w*|update|batch|students?|candidates?|list|role|profile|graduate|engineer|trainee|intern)$/i;

/** Looks like a company name: 1–6 words, each Capitalised / ALLCAPS / digits / & / connector. */
function isCompanyLike_(c) {
  if (!c || c.length < 2 || c.length > 50) return false;
  var words = c.split(/\s+/);
  if (words.length > 6) return false;
  if (PLACEMENT_WORDS_RE.test(words[0])) return false;
  return words.every(function (w) { return /^[A-Z0-9&(]/.test(w) || /^(and|of|de|the|&|pvt\.?|ltd\.?|inc\.?|llp|india)$/i.test(w); });
}

/** Company name from the subject line, e.g. "Acme Corp - Campus Recruitment 2027". */
function companyFromSubject_(subject) {
  var s = cleanSubject_(subject).replace(/^\[[^\]]*\]\s*/, '').replace(/^\([^)]*\)\s*/, '');
  var stop = /\s*(?:\b(?:for|on|is|has|in|today|tomorrow|at|will|from|to|interview|test|drive|recruitment|hiring|placement|internship|ppt|batch|students)\b|\b20\d\d\b|[|,(\[:–—]|\s-\s).*$/i;
  var c;
  // "... drive / shortlist / talk / students  by|of|at|from|with|for  Company ..."
  var m = s.match(/(?:drive|recruitment|hiring|opportunit(?:y|ies)|internship|placement|test|interview|shortlist\w*|ppt|talk|process|openings?|students|candidates|schedule|results?|assessment)\s+(?:by|of|at|from|with|for)\s+(?:the\s+)?(.+)$/i);
  if (m) {
    c = m[1].replace(stop, '').trim();
    if (isCompanyLike_(c)) return c;
  }
  // "Company - Campus Recruitment ..." / "Company | Internship ..." / "Company Placement Drive"
  m = s.match(/^(.+?)\s*(?:[-–—|:]\s*)?(?:campus|on[- ]campus|placement|recruitment|hiring|internship|summer intern|full[- ]time|pre[- ]placement|ppt|online test|online assessment|interview|shortlist|registration|drive|job)/i);
  if (m) {
    c = m[1].replace(/[\s\-–—|:]+$/, '').trim();
    if (isCompanyLike_(c)) return c;
  }
  // "Company is hiring"
  m = s.match(/^(.{2,50}?)\s+is\s+hiring/i);
  if (m && isCompanyLike_(m[1].trim())) return m[1].trim();
  // "Online Assessment schedule - Company" / "New Job Posted: Company - Role"
  var parts = s.split(/\s+[-–—|]\s+|:\s+/).map(function (p) { return p.trim(); });
  for (var i = 1; i < parts.length; i++) {
    c = parts[i].replace(stop, '').trim();
    if (isCompanyLike_(c)) return c;
  }
  return '';
}

function tidyDate_(s) {
  return s.replace(/\s+/g, ' ').replace(/[\s,.\-]+$/, '').trim();
}

/** Pull a deadline-looking date out of free text. */
function findDeadline_(text) {
  // strong phrases: date may come a little later in the sentence
  var strong = '(?:deadline|last\\s+date|(?:register|apply|submit|fill)\\w*\\s+(?:\\w+\\s+){0,4}?(?:by|before|latest\\s+by)|registration\\s+(?:closes|ends|will\\s+close)|on\\s+or\\s+before|latest\\s+by|closes\\s+on)';
  var m = text.match(new RegExp(strong + '[^\\n.]{0,60}?(' + DATE_TIME_RE + ')', 'i'));
  if (m) return tidyDate_(m[1]);
  // weak words: the date must follow right away ("before 31 Dec", "by 5 PM, 28 Dec")
  m = text.match(new RegExp('\\b(?:by|before|till|until)\\s+(?:the\\s+)?(' + DATE_TIME_RE + ')', 'i'));
  return m ? tidyDate_(m[1]) : '';
}

/** Date of a test / interview / talk mentioned in a sentence. */
function findEventDate_(text) {
  var m = text.match(new RegExp('\\b(?:on|held|scheduled|conducted|date)\\b\\W{0,15}(' + DATE_TIME_RE + ')', 'i'));
  return m ? tidyDate_(m[1]) : '';
}

/** What kind of placement email is this? */
function categorize_(subject, body) {
  return categorizeText_(subject) || categorizeText_(body.slice(0, 1500)) || 'Placement Notice';
}

function categorizeText_(s) {
  var cats = [
    ['Shortlist', /short[\s-]?list|selected (students|candidates)|list of selected|final selects|results? (of|for)|congratulations/i],
    ['Interview', /interview/i],
    ['Test / Assessment', /online test|online assessment|aptitude|coding (test|round)|written test|\bOA\b|assessment link|test link/i],
    ['Pre-Placement Talk', /pre[\s-]?placement talk|\bPPT\b/i],
    ['Registration / Deadline', /regist|last date|deadline|google form|forms\.gle|opt[\s-]?in|apply/i],
    ['New Opening', /hiring|recruitment|drive|opening|opportunit|internship|job/i]
  ];
  for (var i = 0; i < cats.length; i++) if (cats[i][1].test(s)) return cats[i][0];
  return '';
}

/**
 * Pull the details for the alert.
 * @return {{category, company, role, deadline, eventDate, ctc, location}}
 */
function extractDetails(email) {
  var subject = email.subject || '';
  var body = (email.body || '').slice(0, 12000);
  var sender = parseSender_(email.from);

  var company = extractField_(body, ['Company Name', 'Name of the Company', 'Name of Company', 'Company', 'Organisation', 'Organization', 'Organisation Name', 'Organization Name', 'Employer', 'Recruiter'])
    || companyFromSubject_(subject);
  if (!company && sender.name && !/placement|tnp|t&p|tpo|cdc|training|career|no-?reply|superset|office/i.test(sender.name + ' ' + sender.email)) {
    company = sender.name;
  }

  var role = extractField_(body, ['Job Role', 'Job Profile', 'Job Title', 'Job Designation', 'Role', 'Profile', 'Position', 'Designation', 'Opening', 'Post']);
  if (!role) {
    var rm = (subject + '\n' + body).match(/\b(?:for\s+(?:the\s+)?(?:role|position|post|profile)\s+of|hiring\s+(?:for\s+)?)\s*([A-Z][^\n,.;()]{2,60})/);
    if (rm) role = rm[1].replace(/\s+(?:role|position|at|in|for)\b.*$/i, '').trim();
  }

  var deadline = extractField_(body, ['Registration Deadline', 'Last Date to Register', 'Last date for registration', 'Last Date to Apply', 'Last Date', 'Deadline', 'Apply By', 'Register By', 'Registration closes', 'Registration Link closes'])
    || findDeadline_(subject + '\n' + body);

  var eventDate = extractField_(body, ['Date & Time', 'Date and Time', 'Test Date', 'Date of Test', 'Interview Date', 'Date of Interview', 'Drive Date', 'Date of Drive', 'PPT Date', 'Date', 'Schedule'])
    || findEventDate_(subject + '\n' + body);
  var ctc = extractField_(body, ['CTC', 'Package', 'Compensation', 'Salary', 'Stipend', 'Remuneration']);
  var location = extractField_(body, ['Job Location', 'Work Location', 'Location', 'Venue', 'Place of Posting']);

  return {
    category: categorize_(subject, body),
    company: company,
    role: role,
    deadline: deadline,
    eventDate: eventDate && eventDate !== deadline ? eventDate : '',
    ctc: ctc,
    location: location
  };
}
