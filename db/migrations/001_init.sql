-- All columns ending in _enc hold AES-256-GCM ciphertext (see lib/crypto.ts).
-- No SSN or payment card fields exist anywhere in this schema, by design.

create table agents (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  name text not null,
  password_hash text not null,
  created_at timestamptz not null default now()
);

create table sessions (
  token_hash text primary key,
  agent_id uuid not null references agents(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table login_attempts (
  id bigserial primary key,
  email text not null,
  succeeded boolean not null,
  at timestamptz not null default now()
);
create index login_attempts_email_at on login_attempts (email, at);

create table leads (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- life_calculator | retirement_calculator | intake | manual
  source text not null,
  -- new | contacted | booked | quoted | client | closed_lost
  status text not null default 'new',
  first_name_enc text,
  last_name_enc text,
  email_enc text,
  email_index text unique,
  phone_enc text,
  sms_consent boolean not null default false,
  sms_consent_at timestamptz,
  email_opt_out boolean not null default false,
  sms_opt_out boolean not null default false,
  interests text[] not null default '{}',
  calc_enc text,
  intake_enc text,
  intake_submitted_at timestamptz,
  review_date date,
  policy_anniversary date,
  unsubscribe_token text not null unique
);
create index leads_status on leads (status);
create index leads_created_at on leads (created_at desc);

create table notes (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references leads(id) on delete cascade,
  agent_id uuid references agents(id) on delete set null,
  body_enc text not null,
  created_at timestamptz not null default now()
);
create index notes_lead on notes (lead_id, created_at desc);

create table messages (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references leads(id) on delete cascade,
  channel text not null, -- email | sms
  template text not null,
  -- Prevents double-sends: e.g. "<lead>:welcome:email" or "<lead>:annual_review:2027:sms"
  dedupe_key text not null unique,
  send_at timestamptz not null,
  -- pending | sent | skipped | failed | logged (no provider configured)
  status text not null default 'pending',
  sent_at timestamptz,
  detail text,
  created_at timestamptz not null default now()
);
create index messages_due on messages (status, send_at);
create index messages_lead on messages (lead_id, created_at desc);

create table audit_log (
  id bigserial primary key,
  agent_id uuid references agents(id) on delete set null,
  action text not null, -- viewed_lead | exported_csv | updated_status | ...
  lead_id uuid,
  at timestamptz not null default now()
);
