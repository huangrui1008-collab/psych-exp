-- Additional evidence only. Never rewrite or backfill an earlier participant's record.
create table public.alien_zoo_evidence (
 pid uuid not null references public.alien_zoo_sessions(pid) on delete cascade,
 kind text not null check (kind in ('event','request','reply','failure')),
 key text not null check (length(key) between 1 and 80),
 payload jsonb not null,
 received_at timestamptz not null default now(),
 primary key(pid,kind,key)
);
alter table public.alien_zoo_evidence enable row level security;
revoke all on public.alien_zoo_evidence from public,anon,authenticated,service_role;
grant insert, select on public.alien_zoo_evidence to service_role;
create view public.alien_zoo_request_counts with (security_invoker=true) as
 select split_part(quota_key,':',2) as session_id, sum(used)::bigint as requests
 from public.study2_quotas where quota_key like 'alien-zoo-minute:%'
 group by 1;
revoke all on public.alien_zoo_request_counts from public,anon,authenticated;
grant select on public.alien_zoo_request_counts to service_role;
