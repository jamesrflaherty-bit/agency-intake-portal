# Agency Intake Portal and Lead Hub

A white-label lead-capture site and dashboard for local businesses. It's built once and resold: each business gets its own deployment and database, and everything specific to it lives in one config file.

It comes in three setups, chosen by `features` in the config:

| Setup | Demo config | What it does |
| --- | --- | --- |
| Insurance | `demo-agency` | Calculators, secure intake form, booking, client reminders (described first below) |
| Contractor | `demo-concrete`, `demo-fence`, `demo-roof` | Receives leads from the cost estimator widget, replies instantly, tracks won jobs |
| Septic | `demo-septic` | Service reminder sign-up, due-date board, health department report deadlines. The demo also has the cost estimator turned on, to show both working together |

## Insurance setup

**What a lead sees**
- **Life insurance calculator** (DIME method) and **retirement income gap calculator**, both labelled "illustrative, not a quote", with an optional "email me my results" form.
- **Secure 7-step intake**: contact details, household, goals, current coverage, beneficiaries, agency-chosen health questions, and consent. **There are no SSN fields**, and text that looks like an SSN is rejected in the browser and on the server.
- **Book a call**: the agency's Calendly or Cal.com page, either embedded or as a link.

**What the agent sees** (`/agent`)
- **Who to call first**: new leads with how long each has waited and a call button, then a pipeline bar that filters the full list, and search.
- A lead page with every intake answer, calculator results, notes, the consent record and message history.
- **Automated follow-up**: a 3-touch email/SMS sequence that stops once a lead books or opts out, plus annual review and policy anniversary reminders for clients. SMS is only sent with recorded consent and inside quiet hours, and every email has an unsubscribe link (including one-click).
- **CSV export**, with protection against spreadsheet formula injection.

**Security**
- Names, emails, phones, intake answers, calculator inputs and notes are encrypted with AES-256-GCM before they reach the database.
- Leads are de-duplicated with a keyed hash of the email, not the email itself.
- Agent passwords are hashed with scrypt, and logins lock after repeated failures.
- Every lead view, status change and export is written to an audit log.
- No payment card data is stored anywhere.

## Contractor setup (cost estimator leads)

1. Add the estimator's address to `estimator.allowedOrigins`, exactly as the browser shows it (`https://example.com`, no trailing slash).
2. List the estimator's project labels in `estimator.projects`. Only these names are quoted in emails and texts. A label that isn't listed is still saved, but messages just say "project".
3. In the estimator's `config.json`, set `lead.hubEndpoint` to `https://<this deployment>/api/estimator-lead`. It works alongside `lead.endpoint` (Formspree) or instead of it.

What happens with a lead:
- The owner gets an email, and a text if `messaging.agentAlertSms` is set. The homeowner gets an email with their range, plus a text if they ticked the box. Follow-ups are queued.
- "Request my exact quote" moves the lead to **Visit requested** and alerts the owner again.
- Marking a job **Won** queues one review request (`reviews.delayHours`, default 72). Undoing Won cancels it. Everyone who is marked Won is asked, whatever they thought of the job. Don't filter by satisfaction: Google and the FTC both prohibit it.
- A past customer who asks for a new estimate becomes a new lead again. Their earlier job stays in the report.
- `ownerReport.monthly: true` emails the owner last month's numbers. The same numbers are at `/agent/report`. Leads added by hand aren't credited to the online tools.

## Agency CRM

Turn it on with `features.crm` (see `config/clients/jp-flaherty.ts`). It adds:

- **Coming up** (`/agent/coming-up`): clients to call because an annuity guarantee ends within 4 months or a term policy within a year.
- **Scores** (`lib/lead-score.ts`): everyone gets 0 to 100 points and a level (Exceptional, Great, Good, Normal), with the reasons shown. The agent's own rating wins. It never uses age, health, income or location.
- **Keep in touch** (`/agent/keep-in-touch`): clients nobody has called in longer than their level calls for (1, 3, 6 or 12 months), three at a time on the home page. Two weeks after someone becomes a client, a reminder asks who else they know. The report compares each level with who became a client, and says when it's too early to tell.
- **Call log**: one tap records how a call went and sets the next one. Six tries, then a letter. The report compares calls, meetings and new clients with 10-3-1.
- **Partners** (`/agent/partners`): local businesses that can refer clients, with calls and visits written down and the next one scheduled.
- **Follow-ups**: anything promised for a day shows on the leads page that day.
- **Client list import** (`/agent/import`): a CSV or pasted spreadsheet. Only recognised columns leave the browser. Rows with a Social Security or card number in a saved field are refused.
- **Do not call**: hides every call button for that person or business.

**Private mode:** `publicSite: false` puts everything behind the sign-in page: public pages redirect to it, the public forms return 404 and search engines are kept out. Only unsubscribe links and the daily job still answer without a login.

Don't commit real client or partner lists. Before going live, replace the values marked "to confirm" in the config.

## Septic setup

- Homeowners sign up at `/septic`. The next due date is the last service date plus `septic.intervalMonths` for their system type. If they don't know the date, the system shows "No date" on the board and no reminder goes out until you set one.
- `/agent/systems` lists what's due. Logging a service moves the due date and starts that visit's health department report deadline (`septic.reportDeadlineDays`). The owner is emailed before the deadline and again if it passes.
- Each due date is reminded once. Closed customers aren't reminded.
- **Check the intervals and the report deadline with each county health department before going live.**

## Protection against abuse and mistakes

- Public forms allow 20 submissions an hour per visitor. After `messaging.dailyFormLimit` (100) a day, leads are still saved, but automatic messages pause and the owner is told once.
- A public form can't change what's on file for an existing person, because it can't prove who is typing. New details are added as a note. Use **Contact details** on the lead page to accept them.
- Text consent is stored word for word and belongs to one phone number. Changing the number clears it, and a form can't undo a STOP. No number gets more than 3 automated texts a day.
- Every message is claimed before it's sent, so overlapping runs can't send it twice. Temporary failures are retried up to 4 times.
- Retries and queued follow-ups go out with the next new lead or the daily job. To send sooner, have any scheduler call `/api/cron` hourly with the `CRON_SECRET`. It's safe to call as often as you like.
- The daily job runs at 14:00 UTC. For a business outside US Eastern time, check that this falls inside `messaging.smsWindow`, or its texts will wait.

## Run it locally

```bash
npm install
npm run setup                     # writes .env.local with fresh secrets
npm run agent:create -- you@example.com "Your Name" "a-long-password"
npm run seed                      # optional: 3 fictional demo leads
npm run dev                       # http://localhost:3000  (agent: /agent)
```

For the other setups, set `CLIENT_SLUG` to `demo-concrete`, `demo-fence`, `demo-roof` or `demo-septic` in `.env.local`. `CLIENT_SLUG` is read at build time too, so rebuild after changing it.

No database or API keys are needed locally. The app uses PGlite, an embedded Postgres stored in `./.data`. Emails and texts are printed to the console instead of being sent.

```bash
npm test          # calculators, encryption, SSN guard, leads + follow-up logic on a real Postgres
npm run lint      # type-check
```

## Onboard a new business

1. Copy the closest demo config in `config/clients/` to `config/clients/<their-slug>.ts` and register it in `config/index.ts`.
2. Fill in their name, phone, license line, brand colors, booking URL, products, health questions, consents and message templates. Contractors can start from the shared messages in `config/shared/contractor-messages.ts`. Text on brand colors is checked for contrast and adjusted automatically. `branding.font` picks the typeface (`mona` unless you say otherwise, `overpass`, or `atkinson` for low-vision readers). The scale-model pictures in `public/models` are made with `tools/photos.html` in the estimator project (`?id=yard-mound-65`, `?id=home`) and don't change with the client. **The agency approves every piece of customer-facing copy**, especially the disclaimers and the SMS consent text.
3. Run `npm test`. The config is validated at startup, so a typo, such as a template referenced but not defined, fails loudly.
4. Deploy (below) with `CLIENT_SLUG=<their-slug>`.

## Deploy (Vercel + Supabase)

1. Create a Supabase project. Copy the **pooled** Postgres connection string into `DATABASE_URL`. Tables are created automatically on first request from `db/migrations/*.sql`.
2. Create a Vercel project from this repo and set every variable in `.env.example`. Generate a new `DATA_ENCRYPTION_KEY` per agency and back it up somewhere safe.
3. `vercel.json` runs `/api/cron` daily for reminders and queued follow-ups. Set `CRON_SECRET`.
4. Create the agency's login: run `npm run agent:create` locally with `DATABASE_URL` pointing at their database.
5. Email: verify a sending domain in Resend and set `RESEND_API_KEY` and `EMAIL_FROM`.
6. SMS: buy a Twilio number and **start A2P 10DLC registration on day one**. It can take 1–3 weeks. Until it's approved, leave the Twilio variables empty and texts are only logged.

## Layout

```
config/            per-agency config + zod schema (the only file that changes per client)
lib/calc/          calculator math (pure, unit-tested) + server-side re-computation
lib/crypto.ts      AES-GCM field encryption, blind index, scrypt passwords
lib/leads.ts       lead storage (encrypt on write, decrypt on read)
lib/notify/        follow-ups, reminders, owner messages and reports, Resend + Twilio senders
lib/septic.ts      service schedules and report deadlines
lib/limits.ts      abuse limits for the public forms
lib/db/            Postgres adapter (postgres.js in prod, PGlite locally) + migration runner
app/               public pages, /agent dashboard, API routes
db/migrations/     SQL schema
```

## Known limits / next steps

- One deployment per business, by design: each business's data stays fully separate.
- Search decrypts leads in memory, which is fine for a small agency's volume (thousands of leads, not millions).
- Not built yet: inbound SMS (replies and STOP handling beyond Twilio's built-in opt-out), CSV *import* of an existing book, multiple agents with roles, and a booking webhook that marks leads "booked" automatically.
