-- Lead hub: estimator leads, won jobs, owner messages, consent log, send limits, septic systems.
-- Same rule as 001: columns ending in _enc are AES-256-GCM ciphertext.
-- Columns ending in _index are keyed hashes: they can be matched, but not read back.

-- Estimates a homeowner saw (list of snapshots, encrypted).
alter table leads add column estimate_enc text;
-- Midpoint of the latest estimate range, in cents. A dollar figure, not PII.
alter table leads add column estimate_value_cents bigint;
-- When the current job was won. Cleared when the lead comes back with a new project.
alter table leads add column won_at timestamptz;
-- What the current job sold for, entered by the owner. Reports fall back to the estimate.
alter table leads add column job_value_cents bigint;
-- Street address for trades that visit the property (estimator, septic).
alter table leads add column address_enc text;

-- One row per job won, so a returning customer's second job doesn't overwrite the first.
create table wins (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references leads(id) on delete cascade,
  won_at timestamptz not null default now(),
  value_cents bigint,
  estimate_cents bigint
);
create index wins_won_at on wins (won_at);
alter table leads add column current_win_id uuid references wins(id) on delete set null;

-- Append-only record of every text-message consent: the exact wording, when, and for which number.
create table sms_consents (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references leads(id) on delete cascade,
  phone_index text not null,
  wording_enc text not null,
  source text not null,
  created_at timestamptz not null default now()
);
create index sms_consents_lead on sms_consents (lead_id, created_at desc);

-- Per-message values for templates ({{project}}, {{range}}, {{dueDate}}), encrypted.
alter table messages add column vars_enc text;
-- A row is claimed (status 'sending') before it goes out, so two runs can't send it twice.
alter table messages add column claimed_at timestamptz;
alter table messages add column attempts integer not null default 0;
-- Which number a text went to, for the per-number daily limit.
alter table messages add column phone_index text;

-- Messages to the business owner: new-lead alerts, deadline warnings, monthly reports.
-- The key prevents double-sends, e.g. "monthly:2027-01:email".
create table owner_messages (
  key text primary key,
  channel text not null, -- email | sms
  subject_enc text,
  body_enc text not null,
  -- pending | sending | sent | logged | failed
  status text not null default 'pending',
  send_at timestamptz not null default now(),
  claimed_at timestamptz,
  attempts integer not null default 0,
  sent_at timestamptz,
  detail text,
  created_at timestamptz not null default now()
);
create index owner_messages_due on owner_messages (status, send_at);

-- Counters for abuse limits on public forms. Keys are hashed; old rows are deleted by the daily job.
create table rate_limits (
  key text not null,
  window_start timestamptz not null,
  n integer not null,
  primary key (key, window_start)
);

-- Septic: one row per household sewage treatment system the company services.
create table septic_systems (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references leads(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  address_enc text,
  address_index text not null,
  county text,
  -- tank_leach | aerobic | mound | sand_filter | other | not_sure
  system_type text not null default 'not_sure',
  -- How often the health department permit requires service, in months.
  interval_months integer not null,
  last_service_date date,
  -- Empty when the service history is unknown.
  next_due_date date,
  -- The due date the homeowner was last reminded about.
  reminded_due_date date,
  permit_number_enc text,
  unique (lead_id, address_index)
);
create index septic_systems_due on septic_systems (next_due_date);

-- One row per completed service. Each has its own health department report and deadline.
create table septic_reports (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references septic_systems(id) on delete cascade,
  service_date date not null,
  due_date date not null,
  filed_at timestamptz,
  unique (system_id, service_date)
);
create index septic_reports_due on septic_reports (due_date);
