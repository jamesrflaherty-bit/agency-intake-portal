-- One login is the owner: the only one who can add, remove or reset logins, or hand ownership over.
-- Existing databases: the first login that was made is the owner until it's handed over.
alter table agents add column is_owner boolean not null default false;
update agents set is_owner = true where id = (select id from agents order by created_at, id limit 1);
create unique index agents_one_owner on agents (is_owner) where is_owner;
