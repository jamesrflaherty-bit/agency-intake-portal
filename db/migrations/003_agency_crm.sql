-- Agency CRM: policies and annuities, follow-ups, referral partners.
-- Same rule as before: columns ending in _enc are AES-256-GCM ciphertext. No policy numbers, SSNs or card numbers.

-- They asked not to be called. Calls are hidden everywhere until this is cleared.
alter table leads add column do_not_call boolean not null default false;

create table policies (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references leads(id) on delete cascade,
  created_at timestamptz not null default now(),
  -- annuity | term | permanent | final_expense | other
  kind text not null,
  carrier_enc text,
  -- Death benefit, or the deposit for an annuity. A dollar figure, not PII.
  amount_cents bigint,
  issue_date date,
  -- When the annuity's rate guarantee ends, or the term policy runs out.
  key_date date,
  -- Set once the date has been dealt with (renewed, moved, let go), so it leaves the list.
  handled_at timestamptz
);
create index policies_lead on policies (lead_id);
create index policies_key_date on policies (key_date) where handled_at is null;

-- Local businesses that can send clients: accountants, attorneys, funeral homes. Public business details.
create table partners (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null,
  name_key text not null unique,
  kind text not null default '',
  city text not null default '',
  phone text not null default '',
  website text not null default '',
  why text not null default '',
  -- The person to ask for, once known.
  contact_enc text,
  -- to_contact | contacted | met | referring | not_now
  stage text not null default 'to_contact',
  do_not_call boolean not null default false,
  last_touch_at timestamptz
);

create table partner_touches (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references partners(id) on delete cascade,
  agent_id uuid references agents(id) on delete set null,
  at timestamptz not null default now(),
  -- call | visit | email | letter
  how text not null,
  body_enc text
);
create index partner_touches_partner on partner_touches (partner_id, at desc);

alter table leads add column partner_id uuid references partners(id) on delete set null;

-- "Call back Tuesday." Belongs to a person or a partner.
create table follow_ups (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid references leads(id) on delete cascade,
  partner_id uuid references partners(id) on delete cascade,
  due_date date not null,
  title_enc text not null,
  done_at timestamptz,
  created_at timestamptz not null default now(),
  check ((lead_id is null) <> (partner_id is null))
);
create index follow_ups_due on follow_ups (due_date) where done_at is null;
