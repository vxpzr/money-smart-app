# Security policy

Money Smart holds people's financial records, so security reports are taken seriously.

## Reporting a vulnerability

**Please don't open a public issue.** Use GitHub's private reporting instead: **Security → Report a vulnerability** on this repository. Include:

- what the issue is and where (file, route or table)
- steps to reproduce, or a proof of concept
- what an attacker could do with it

You'll get an acknowledgement within a few days. Please give a reasonable window to fix it before you disclose it.

## In scope

- Getting into an instance without the owner's password **and** passkey (or a recovery code)
- Reading or changing data through the Supabase API that RLS should block
- Leaking the secret key, session tokens or financial data
- XSS, CSRF, injection (including CSV formula injection), or a CSP bypass

## Out of scope

- Self-hosted instances that are misconfigured, e.g. sign-ups left on, `SETUP_TOKEN` left set, or the secret key exposed by the operator
- Denial of service, rate-limit tuning, or missing headers with no demonstrated impact
- Anything that needs a compromised device or browser of the owner's

## Hardening checklist for self-hosters

- Sign-ups **off** in Supabase Auth; leaked password protection **on**
- `SETUP_TOKEN` removed after creating your account
- `SUPABASE_SECRET_KEY` marked sensitive in Vercel and never prefixed `NEXT_PUBLIC_`
- `APP_ORIGIN` set to your exact production origin
- Recovery codes stored offline
