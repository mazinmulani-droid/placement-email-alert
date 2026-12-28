/**
 * ============================================================
 *  PLACEMENT EMAIL ALERT — FILTER RULES  (this is the file you edit)
 * ============================================================
 *
 * How scoring works (each email gets a score; see README "Tuning"):
 *   - Sender in TRUSTED list ........................ +8
 *   - Sender on your institute domain whose address
 *     looks like the placement cell (placement, tnp,
 *     tpo, cdc, career...) ........................... +6
 *   - Any other sender on your institute domain ...... +1
 *   - Each STRONG keyword: +4 if in subject, +2 if only in body
 *   - Each MEDIUM keyword: +1 (total capped at +4)
 *   - Each NEGATIVE keyword: -4 if in subject, -2 if only in body (capped at -8)
 *   - Mentions your batch year (e.g. "2027 batch") ... +2
 *   - Mentions your branch (ECE / all branches) ...... +1
 *   - Sender in BLOCKED list -> ignored, unless also trusted
 *
 *   score >= SETTINGS.alertThreshold  -> "Placement" label + Telegram + forward
 *   score >= SETTINGS.maybeThreshold  -> "Placement/Maybe" label only (no alert)
 *   lower                             -> left alone
 *
 * Keywords are case-insensitive and match whole words
 * ("CDC" will not match inside "ABCDCD").
 *
 * After editing: click Save (disk icon) in the Apps Script editor.
 * Then run `dryRunLast7Days` to see how your inbox would be scored.
 */

var SETTINGS = {
  alertThreshold: 6,
  maybeThreshold: 3,

  labelAlert: 'Placement',
  labelMaybe: 'Placement/Maybe',

  sendTelegram: true,        // needs TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID in Script properties
  forwardToGmail: true,      // needs FORWARD_TO in Script properties
  telegramForMaybe: false,   // true = also send a quiet Telegram ping for "maybe" emails

  rescueFromSpam: true,      // move important placement emails out of Spam into Inbox
  markImportant: true,       // mark the thread Important in the institute inbox
  starAlerted: true,         // star the alerted message

  initialLookbackHours: 24,  // on first run, also check the last N hours of mail
  overlapMinutes: 15,        // re-check this much time before the last run (no duplicate alerts)
  maxThreadsPerRun: 100,

  weeklyHeartbeat: true      // Monday-morning Telegram "still running" message
};

var RULES = {
  /**
   * Your institute email domain(s), e.g. 'nitxyz.ac.in'.
   * Leave empty to auto-detect from the account the script runs as.
   */
  instituteDomains: [],

  /** Exact sender addresses that are ALWAYS important (placement cell, TPO, coordinators). */
  trustedSenders: [
    // 'placement@yourcollege.ac.in',
    // 'tnp@yourcollege.ac.in',
    // 'tpo.office@yourcollege.ac.in',
    // 'placement.coordinator.ece@yourcollege.ac.in',
  ],

  /** Whole domains that are ALWAYS important (placement portals your college uses). */
  trustedDomains: [
    'joinsuperset.com'       // Superset: many colleges post on-campus drives here. Remove if unused.
  ],

  /**
   * On your institute domain, a sender whose address/name contains one of these
   * is treated as the placement cell (+6). Regular expressions, case-insensitive.
   */
  placementSenderPatterns: [
    'placement', 'tnp', 't&p', 't\\s*and\\s*p', 'tpo', 'tpc', 'training', 'career',
    'cdc', 'crc', 'recruit', 'corporate', 'industry', 'internship'
  ],

  /** Senders that are never alerted (unless they are also trusted). */
  blockedSenders: [
    // 'newsletter@someclub.yourcollege.ac.in',
  ],

  /** Domains that are never alerted. Off-campus job portals are here because you
   *  asked for ON-CAMPUS only — delete any you DO want alerts from. */
  blockedDomains: [
    'linkedin.com', 'naukri.com', 'internshala.com', 'unstop.com', 'indeed.com',
    'glassdoor.com', 'foundit.in', 'coursera.org', 'udemy.com', 'nptel.ac.in',
    'quora.com', 'medium.com', 'youtube.com', 'facebookmail.com', 'instagram.com'
  ],

  /** STRONG signals: +4 in subject, +2 in body. */
  strongKeywords: [
    'placement drive', 'campus drive', 'campus placement', 'campus placements',
    'campus recruitment', 'campus hiring', 'on-campus', 'on campus', 'pool campus',
    'pool drive', 'recruitment drive', 'hiring drive', 'placement cell',
    'training and placement', 'training & placement', 'T&P', 'TPO', 'placement office',
    'career development cell', 'CDC', 'pre-placement talk', 'pre placement talk',
    'placement process', 'placement season', 'shortlist', 'shortlisted', 'short-listed',
    'short listed', 'list of selected', 'selected students', 'selected candidates',
    'final selects', 'interview schedule', 'interview slot', 'interview shortlist',
    'online assessment', 'online test', 'aptitude test', 'coding test', 'coding round',
    'technical interview', 'HR interview', 'group discussion', 'registration deadline',
    'last date to register', 'last date for registration', 'last date to apply',
    'register before', 'job opening', 'job openings', 'internship opportunity',
    'internship drive', 'summer internship', 'full time opportunity',
    'full-time opportunity', 'PPO', 'job description', 'eligibility criteria',
    'eligible students', 'opt-in', 'opt in for'
  ],

  /** MEDIUM signals: +1 each, total capped at +4. */
  mediumKeywords: [
    'CTC', 'LPA', 'stipend', 'package', 'CGPA', 'backlogs', 'B.Tech', 'B. Tech',
    'eligibility', 'register', 'registration', 'google form', 'forms.gle', 'deadline',
    'venue', 'reporting time', 'HackerRank', 'HackerEarth', 'Mettl', 'AMCAT',
    'CoCubes', 'Superset', 'JD', 'PPT', 'interview', 'assessment', 'recruitment',
    'hiring', 'internship', 'offer letter', 'resume', 'dress code', 'bond',
    'job location', 'apply', 'round'
  ],

  /** NEGATIVE signals (promotions / newsletters / noise): -4 in subject, -2 in body. */
  negativeKeywords: [
    'unsubscribe', 'newsletter', 'webinar', 'masterclass', 'bootcamp', 'enroll now',
    'enrol now', 'limited seats', 'limited time', '% off', 'discount', 'coupon',
    'cashback', 'sale', 'free trial', 'certification course', 'online course',
    'scholarship test', 'win prizes', 'hackathon', 'quiz', 'fest', 'view in browser',
    'sponsored', 'refer and earn', 'paid internship program', 'guaranteed placement',
    'placement assistance', 'job guarantee', '100% placement'
  ],

  /** Your profile: small boost when an email mentions your batch / branch. */
  myBatchYears: ['2027'],
  myBranches: [
    'ECE', 'Electronics and Communication', 'Electronics & Communication',
    'Electronics and Telecommunication', 'circuit branches', 'circuital branches',
    'all branches', 'all B.Tech branches'
  ]
};
