begin;
-- Additive storage for the game. Historical report/game rows are never rewritten.
create table if not exists public.alien_zoo_sessions (
 pid uuid primary key, token_hash text not null,
 group_name text not null check(group_name in ('A','B')),
 entry_mode text not null check(entry_mode in ('random','fixed')),
 record_origin text not null check(record_origin in ('cloud_session','existing_browser')),
 status text not null default 'in_progress' check(status in ('in_progress','exited','finished_with_placeholders','completed')),
 current_step text not null default 'consent',
 client_seq bigint not null default 0 check(client_seq>=0),
 snapshot_hash text not null default '', record jsonb not null default '{}',
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 finished_at timestamptz
);
create index if not exists alien_zoo_sessions_created_pid on public.alien_zoo_sessions(created_at,pid);
alter table public.alien_zoo_sessions enable row level security;
revoke all on public.alien_zoo_sessions from public,anon,authenticated;
-- Remove any pre-existing column-level grants as well; safe on rerun.
do $$ declare c record; begin
 for c in select column_name from information_schema.columns where table_schema='public' and table_name='alien_zoo_sessions' loop
  execute format('revoke all (%I) on public.alien_zoo_sessions from public,anon,authenticated',c.column_name);
 end loop;
end $$;
grant all on public.alien_zoo_sessions to service_role;
create or replace function public.alien_zoo_backend_ready() returns boolean
language sql security definer set search_path=public,pg_temp as $$
 select coalesce((select relrowsecurity from pg_class where oid=to_regclass('public.alien_zoo_sessions')),false)
 and not has_table_privilege('anon','public.alien_zoo_sessions','SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
 and not has_table_privilege('authenticated','public.alien_zoo_sessions','SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
 and not has_any_column_privilege('anon','public.alien_zoo_sessions','SELECT,INSERT,UPDATE,REFERENCES')
 and not has_any_column_privilege('authenticated','public.alien_zoo_sessions','SELECT,INSERT,UPDATE,REFERENCES');
$$;
create or replace function public.alien_zoo_field_schema()
returns table(table_name text,column_name text,data_type text)
language sql security definer set search_path=public,pg_temp as $$
 select c.table_name::text,c.column_name::text,c.data_type::text from information_schema.columns c
 where c.table_schema='public' and c.table_name='alien_zoo_sessions' and c.column_name not in ('token_hash','snapshot_hash') order by c.ordinal_position;
$$;
revoke all on function public.alien_zoo_backend_ready(),public.alien_zoo_field_schema() from public,anon,authenticated;
grant execute on function public.alien_zoo_backend_ready(),public.alien_zoo_field_schema() to service_role;
commit;
