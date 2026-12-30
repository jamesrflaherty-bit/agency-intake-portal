-- How good a lead is, and what happened on each call.

-- The agent's own rating. Empty means the app works it out: exceptional | great | good | normal
alter table leads add column rating text;

create table lead_touches (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references leads(id) on delete cascade,
  agent_id uuid references agents(id) on delete set null,
  at timestamptz not null default now(),
  -- no_answer | message | talked | meeting | not_interested
  result text not null,
  body_enc text
);
create index lead_touches_lead on lead_touches (lead_id, at desc);
create index lead_touches_at on lead_touches (at);

-- Reminders the app set after a call. The next call replaces them.
alter table follow_ups add column auto boolean not null default false;
