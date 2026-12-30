-- Asking new clients who else they know, and checking whether the scores are right.

-- Why the app set a reminder. Empty for ordinary ones: referral
alter table follow_ups add column why text;

-- The level the score gave someone just before a call. Empty when they were already a client.
alter table lead_touches add column rating text;
