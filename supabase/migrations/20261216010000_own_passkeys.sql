-- Passkeys implemented by the app (SimpleWebAuthn) instead of Supabase MFA.
--
-- The server verifies a passkey (or a one-time recovery code) and records the CURRENT Supabase
-- session id in verified_sessions. RLS on every table then requires that record. The session id
-- comes from the Supabase-signed JWT, so it can't be forged, and only the server (secret key) can
-- write verified_sessions. Signing out deletes the auth session, which deletes the record.
-- Supabase's own aal2 is deliberately NOT accepted: with just a password, anyone could enrol a
-- Supabase TOTP factor through the public API and reach aal2 without the passkey.

alter table public.audit_log drop constraint audit_log_event_check;
alter table public.audit_log add constraint audit_log_event_check check (event in (
  'sign_in', 'sign_out', 'passkey_added', 'passkey_removed', 'totp_added', 'totp_removed',
  'recovery_code_used', 'recovery_codes_generated', 'export', 'delete_all', 'settings_changed'
));

create table public.passkeys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  credential_id text not null unique check (char_length(credential_id) <= 1024),
  public_key text not null check (char_length(public_key) <= 4096),
  counter bigint not null default 0,
  transports text[] not null default '{}',
  device_type text not null check (device_type in ('singleDevice', 'multiDevice')),
  backed_up boolean not null default false,
  name text not null check (char_length(name) between 1 and 60),
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
create index passkeys_user_idx on public.passkeys (user_id);

create table public.webauthn_challenges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  session_id uuid not null,
  kind text not null check (kind in ('register', 'authenticate')),
  challenge text not null,
  expires_at timestamptz not null default now() + interval '5 minutes',
  created_at timestamptz not null default now()
);
create index webauthn_challenges_lookup_idx on public.webauthn_challenges (user_id, session_id, kind);

create table public.verified_sessions (
  session_id uuid primary key references auth.sessions (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  method text not null check (method in ('passkey', 'recovery_code', 'enrolment')),
  verified_at timestamptz not null default now()
);
create index verified_sessions_user_idx on public.verified_sessions (user_id);

create table public.recovery_codes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  code_hash text not null unique,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index recovery_codes_user_idx on public.recovery_codes (user_id);

-- Server-only tables: RLS on with no policies and no grants, so only the secret key reaches them.
do $$
declare
  t text;
begin
  foreach t in array array['passkeys', 'webauthn_challenges', 'verified_sessions', 'recovery_codes']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon, authenticated, public', t);
  end loop;
end;
$$;

-- True when the caller's current session passed the passkey (or a recovery code) in the last 7 days.
create or replace function public.second_factor_ok()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.verified_sessions v
    join auth.sessions s on s.id = v.session_id
    where v.session_id = nullif(auth.jwt() ->> 'session_id', '')::uuid
      and v.user_id = auth.uid()
      and s.user_id = auth.uid()
      and v.verified_at > now() - interval '7 days'
  );
$$;

-- What the sign-in gate needs to know: is this session verified, and does a passkey exist yet?
create or replace function public.auth_status()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'verified', public.second_factor_ok(),
    'has_passkey', exists (select 1 from public.passkeys where user_id = auth.uid())
  );
$$;

revoke all on function public.second_factor_ok() from public, anon;
revoke all on function public.auth_status() from public, anon;
grant execute on function public.second_factor_ok() to authenticated;
grant execute on function public.auth_status() to authenticated;

-- Swap the Supabase-aal2 requirement for ours on every data table.
do $$
declare
  t text;
begin
  foreach t in array array['profiles', 'accounts', 'categories', 'recurring_items', 'transactions', 'budgets', 'savings_goals', 'goal_contributions', 'csv_import_profiles', 'audit_log']
  loop
    execute format('drop policy require_aal2 on public.%I', t);
    execute format('create policy require_second_factor on public.%I as restrictive to authenticated using ((select public.second_factor_ok())) with check ((select public.second_factor_ok()))', t);
  end loop;
end;
$$;
