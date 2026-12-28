# Placement Email Alert

Watches your **institute Gmail** and sends you an alert as soon as an important **on-campus placement email** arrives. That covers new company drives, registration deadlines, shortlists, test and interview schedules, PPTs, and anything from the placement cell. It ignores spam, newsletters, promotions and routine mail.

- Runs in **Google's cloud** as a Google Apps Script under your institute account, so it works with your laptop off.
- Checks every **5 minutes**, including Spam and the Promotions/Updates tabs.
- For each important email it will:
  - send a **Telegram** message with the company, role, deadline, test or interview date, CTC and an **Open email** button,
  - **forward** the email (with attachments) to your personal Gmail, with the subject starting `[PLACEMENT]`,
  - add the Gmail label **Placement**, star the email, mark it Important, and move it to Inbox if it was in Spam.
- Borderline emails only get the label **Placement/Maybe**, so you can skim them now and then.
- Every Monday it sends a quiet "still running" message, and a ⚠️ message if it ever breaks.

| File | What it is |
|---|---|
| `Rules.gs` | **The file you edit**: trusted senders, blocklist, keywords, thresholds, settings |
| `Classifier.gs` | Scoring and detail extraction (no need to edit) |
| `Code.gs` | Gmail, Telegram, triggers, setup and test functions |
| `appsscript.json` | Project manifest (time zone Asia/Kolkata) |
| `test/` | Offline tests. Rules: `node test/run_tests.js`. Sending: `node test/run_alert_test.js` |

---

## Setup (about 15 minutes)

You paste all passwords and tokens in yourself. They go in the script's private settings and never in the code.

### 1. Create your Telegram bot (phone)
1. In Telegram, open **@BotFather** (it has the blue verified tick) and send `/newbot`.
2. Pick a name (e.g. *Placement Alerts*) and a username ending in `bot` (e.g. `myname_placement_bot`).
3. BotFather replies with a **token** like `123456789:AA...`. Keep this chat open; you'll copy the token in step 3. Treat the token like a password.
4. Tap the link to your new bot, press **Start**, and send it any message (e.g. `hi`). The script needs this to find your chat.

### 2. Create the script in your INSTITUTE account (Mac browser)
1. Open **https://script.google.com** and check that the avatar at the top right is your **institute** account, not your personal Gmail. If both are signed in, switch to the institute account, or use a separate Chrome profile.
2. Click **New project** and rename it (top left) to `Placement Email Alert`.
3. Click the gear ⚙️ **Project Settings**:
   - Tick **Show "appsscript.json" manifest file in editor**.
   - Set **Time zone** to `(GMT+05:30) India Standard Time`.

### 3. Add your secrets (Project Settings → Script properties → Add script property)

| Property | Value |
|---|---|
| `TELEGRAM_BOT_TOKEN` | the token from BotFather |
| `FORWARD_TO` | your **personal** Gmail address |
| `TELEGRAM_CHAT_ID` | add this in step 5 |

Click **Save script properties**.

### 4. Paste the code
Go back to the **Editor** (`< >` icon). On your Mac, copy each file with Terminal, one command at a time, and paste it into the editor:

```bash
pbcopy < ~/Documents/practice/placement_email_alert/Code.gs
```
Paste this into the existing `Code.gs` file, replacing everything in it.

```bash
pbcopy < ~/Documents/practice/placement_email_alert/Rules.gs
```
Click **+ → Script**, name it `Rules`, and paste.

```bash
pbcopy < ~/Documents/practice/placement_email_alert/Classifier.gs
```
Click **+ → Script**, name it `Classifier`, and paste.

```bash
pbcopy < ~/Documents/practice/placement_email_alert/appsscript.json
```
Paste this into `appsscript.json`, replacing everything in it.

Click 💾 **Save**. You can also open the files in TextEdit and copy them from there.

### 5. Authorize and get your Telegram chat ID
1. In the function dropdown at the top of the editor, pick **`getTelegramChatId`** and click **Run**.
2. Google asks for permission. Choose your institute account. If it says *"Google hasn't verified this app"*, click **Advanced → Go to Placement Email Alert (unsafe)**. That warning appears for any personal script; this is your own code. Then click **Allow**.
   - The script asks to read, label and send Gmail, to connect to an external service (Telegram), and to run on a schedule.
3. The **Execution log** at the bottom shows `Chat ID: 123456789`. Add it as the `TELEGRAM_CHAT_ID` script property (step 3).

### 6. Check that everything is connected
Run **`setupCheck`**. Within a few seconds you should get:
- a Telegram message saying ✅ *Placement alert is connected*,
- an email in your personal Gmail with the subject *[PLACEMENT] Test — forwarding works*.

Then run **`sendSampleAlert`** to see what a real alert looks like, built from a made-up email.

### 7. Make the forwarded emails ring on your phone (personal Gmail)
1. In personal Gmail on the web, open the search bar options ⚙ (the sliders icon), set **Subject** to `[PLACEMENT]`, and click **Create filter**.
2. Tick **Star it**, **Never send it to Spam**, **Always mark it as important**, and **Apply the label → New label "Placement"**. Click **Create filter**.
3. Set up notifications in the Gmail phone app:
   - **Android:** Settings → your personal account → *Manage labels* → **Placement** → turn on *Label notifications* and *Notify for every message*. You can also pick a distinct sound.
   - **iPhone:** Settings → your personal account → Notifications → **High priority only**. The filter marks these emails as important, so they'll come through even when other mail is quiet.

Telegram is the main instant alert. The Gmail copy is your backup and a searchable archive.

### 8. Check your filters on your real inbox, then switch it on
1. Run **`dryRunLast7Days`**. It scores your last 7 days of mail and prints ALERT / MAYBE / IGNORE / BLOCKED lists, with the reason for each score. It sends nothing and labels nothing.
2. Look for placement emails that ended up in IGNORE, and junk that ended up in ALERT. Fix them in `Rules.gs` (see *Tuning* below), save, and run the dry run again.
3. When the lists look right, run **`installTrigger`**. From then on it checks every 5 minutes. The first check also looks back over the last 24 hours, so you may get alerts for yesterday's placement emails straight away.

---

## Live test with a real email

From your **personal** Gmail, send this to your **institute** address:

> **Subject:** Test Company - On-Campus Placement Drive 2027 Batch | Registration Deadline
>
> Dear Students,
>
> Test Company is conducting an on-campus recruitment drive for the 2027 batch (ECE, EEE, CSE).
>
> Company Name: Test Company
> Job Role: Embedded Systems Intern + PPO
> CTC: 12 LPA
> Last date to register: 31st December 2026, 11:59 PM
>
> Register via the Google Form. Online test on 5th January 2027.
>
> Regards,
> Training & Placement Cell

Within 5 minutes you should see:
- A Telegram alert with **⏰ Registration / Deadline**, Company *Test Company*, Role *Embedded Systems Intern + PPO*, Deadline *31st December 2026, 11:59 PM*, and an **Open email** button.
- A forwarded copy in your personal Gmail with the subject **[PLACEMENT] Registration / Deadline | Test Company | …**.
- The label **Placement** and a ⭐ on the email in your institute inbox.

To check immediately instead of waiting, run **`processNewMail`** in the editor. Afterwards, delete the test email or leave it; it won't alert twice.

---

## Tuning the filters (`Rules.gs`)

Edit `Rules.gs` in the Apps Script editor and click Save. The next check uses your changes. To keep your local copy in sync, make the same edit in `~/Documents/practice/placement_email_alert/Rules.gs`.

| You want to… | Do this |
|---|---|
| Always get mail from the placement cell or a coordinator | Add the address to `trustedSenders`, e.g. `'placement@yourcollege.ac.in'` |
| Trust your college's placement portal | Add its domain to `trustedDomains`. `joinsuperset.com` is there already; remove it if you don't use Superset. |
| Stop alerts from a sender or site | Add it to `blockedSenders` or `blockedDomains`. Trusted always wins over blocked. |
| Get off-campus portal mail too (LinkedIn, Naukri, Unstop…) | Remove those domains from `blockedDomains` |
| Catch a missed email type | Add its key phrase to `strongKeywords` |
| Stop a kind of junk | Add its phrase to `negativeKeywords` |
| Get fewer alerts overall | Raise `SETTINGS.alertThreshold` (default 6) |
| Get more alerts overall | Lower it to 5 or 4. Borderline emails already land in **Placement/Maybe**. |
| Get pinged for "maybe" emails too | Set `telegramForMaybe: true`. These pings are silent, without sound. |
| Turn off Telegram or the Gmail forward | Set `sendTelegram` or `forwardToGmail` to `false` |

**How the score works:** the placement-cell sender on your institute domain gives +6, a trusted sender +8, each strong keyword +4 in the subject (+2 in the body), medium keywords up to +4, promo words down to −8, and your batch year or branch +2 / +1. A score of **6 or more** alerts you, **3–5** goes to Maybe, and anything lower is ignored. The address of the placement cell is detected automatically (names containing *placement, tnp, tpo, cdc, career, training…*), but adding the exact addresses to `trustedSenders` is more reliable.

**When something is wrong:**
- An email was missed, or junk got through: run `dryRunLast7Days`, find the email, and read its reasons line. It tells you exactly which rule to change.
- **Test your rule changes offline:** add the email (from / subject / body) to `test/samples.js` with the expected result, then run this from the `placement_email_alert` folder:

```bash
node test/run_tests.js -v
```

---

## Everyday commands (function dropdown → Run)

| Function | Does |
|---|---|
| `processNewMail` | Check now (this is what the 5-minute trigger runs) |
| `dryRunLast7Days` | Score the last 7 days without alerting or labelling |
| `setupCheck` | Re-test Telegram, forwarding and settings |
| `sendSampleAlert` | Send an example alert |
| `installTrigger` | Turn automatic checking on |
| `uninstall` | Turn automatic checking off |
| `resetWatermark` | Forget the last check time; the next run looks back 24 h |

Past runs and errors are listed under **Executions** (the ▶☰ icon on the left of the editor).

## Troubleshooting

- **"Access blocked" or "This app is blocked by your administrator" when authorizing.** Your institute's Google Workspace admin has disabled Apps Script. As a workaround, set your institute Gmail to auto-forward everything to your personal Gmail (Settings → Forwarding and POP/IMAP). Then create this same script in your **personal** account and put your institute domain in `RULES.instituteDomains` (e.g. `['yourcollege.ac.in']`). If forwarding is blocked too, ask the T&P cell or the IT helpdesk.
- **Telegram test works, but forwarded emails never arrive.** Your institute may block sending mail outside the college domain. Keep Telegram and set `forwardToGmail: false`.
- **No Telegram message.** Run `setupCheck` and read the log. `401` means the token is wrong. `400 chat not found` means the chat ID is wrong, or you never pressed **Start** in your bot.
- **Missed an alert.** Check **Executions** for failures, then run `dryRunLast7Days` to see that email's score.
- **Duplicate alerts.** These shouldn't happen: the script remembers the last 300 alerted emails. If you ran `installTrigger` twice, that's fine too, because it removes old triggers first.

## Privacy and limits

- Everything runs inside your Google account. The only data that leaves Google is the alert text sent to your own Telegram bot.
- Your token, chat ID and personal address are stored in **Script properties**, not in the code. Don't share edit access to the project, and if a token ever leaks, revoke it in BotFather with `/revoke`.
- A check every 5 minutes is well within Apps Script's free quotas for a student account.
