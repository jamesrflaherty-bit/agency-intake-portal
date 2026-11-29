# Agency Intake Portal

A white-label lead-capture site for independent life, annuity and retirement insurance agencies. It's built once and resold: each agency gets its own deployment, and everything specific to that agency lives in one config file.

**What a lead sees**
- **Life insurance calculator** (DIME method) and **retirement income gap calculator**, both labelled "illustrative, not a quote", with an optional "email me my results" form.
- **Secure 7-step intake**: contact details, household, goals, current coverage, beneficiaries, agency-chosen health questions, and consent. **There are no SSN fields**, and text that looks like an SSN is rejected in the browser and on the server.
- **Book a call**: the agency's Calendly or Cal.com page, either embedded or as a link.

**What the agent sees** (`/agent`)
- A lead list with status tabs and search, and a lead page with every intake answer, calculator results, notes, the consent record and message history.
- **Automated follow-up**: a 3-touch email/SMS sequence that stops once a lead books or opts out, plus annual review and policy anniversary reminders for clients. SMS is only sent with recorded consent and inside quiet hours, and every email has an unsubscribe link (including one-click).
- **CSV export**, with protection against spreadsheet formula injection.

**Security**
- Names, emails, phones, intake answers, calculator inputs and notes are encrypted with AES-256-GCM before they reach the database.
- Leads are de-duplicated with a keyed hash of the email, not the email itself.
- Agent passwords are hashed with scrypt, and logins lock after repeated failures.
- Every lead view, status change and export is written to an audit log.
- No payment card data is stored anywhere.

## Run it locally

```bash
npm install
npm run setup                     # writes .env.local with fresh secrets
npm run agent:create -- you@example.com "Your Name" "a-long-password"
npm run seed                      # optional: 3 fictional demo leads
npm run dev                       # http://localhost:3000  (agent: /agent)
```

No database or API keys are needed locally. The app uses PGlite, an embedded Postgres stored in `./.data`. Emails and texts are printed to the console instead of being sent.

```bash
npm test          # calculators, encryption, SSN guard, leads + follow-up logic on a real Postgres
npm run lint      # type-check
```

## Onboard a new agency

1. Copy `config/clients/demo-agency.ts` to `config/clients/<their-slug>.ts` and register it in `config/index.ts`.
2. Fill in their name, phone, license line, brand colors, booking URL, products, health questions, consents and message templates. **The agency approves every piece of customer-facing copy**, especially the disclaimers and the SMS consent text.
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
lib/notify/        follow-up sequence, reminders, Resend + Twilio senders
lib/db/            Postgres adapter (postgres.js in prod, PGlite locally) + migration runner
app/               public pages, /agent dashboard, API routes
db/migrations/     SQL schema
```

## Known limits / next steps

- One deployment per agency, by design: each agency's data stays fully separate.
- Search decrypts leads in memory, which is fine for a small agency's volume (thousands of leads, not millions).
- Not built yet: inbound SMS (replies and STOP handling beyond Twilio's built-in opt-out), CSV *import* of an existing book, a monthly leads report email for the retainer, multiple agents with roles, and a booking webhook that marks leads "booked" automatically.
