# Money Smart

A private, self-hosted money tracker for one person: spending, savings, bills and subscriptions, budgets, trips, HECS and tax time. Run your own copy: entirely on your computer, free on Vercel + Supabase, or on your own server. Whichever you choose, it's locked so that **only you** can ever sign in.

## What it does

- **Dashboard**: money in and out, what's left over, cash flow over 6 months, bills coming up, and where your latest pay should go.
- **Transactions**: add by hand or import a CSV from your bank. Duplicates are skipped and column mappings are remembered per bank.
- **Bills & subscriptions**: weekly to yearly, with auto-pay, a "set aside" fund for big yearly bills, reminders, and a calendar file for your phone.
- **Pay day planner**: splits each pay into bills due before the next one, savings for goals and trips, and what's left to spend per day.
- **Savings goals and an emergency fund**: the emergency fund target is worked out from what life actually costs you.
- **Budgets and insights**: monthly limits per category, and a plain-English read on your spending (this month vs. the same point last month, by category, weekday and payee).
- **Trip planner and trip mode**: booked costs with deposits, a spending budget in the local currency at live exchange rates, cash to take, a savings plan per pay, and a phone-first "left to spend today" mode while you're away.
- **Australian extras**: HECS/HELP projections (indexation, compulsory repayments, payoff year), and tax time (tag deductions, estimates, working-from-home calculator, CSV for your tax agent).
- **Accounts**: everyday, savings, credit, loans, super, BNPL and HECS, plus net position and same-name disambiguation.

Light and dark themes, animated throughout, and usable on a phone.

## Security model

This handles your financial life, so it's built to be boring to attack:

- **One owner per instance.** Sign-ups are off. `OWNER_EMAIL` is the only address allowed, checked in the proxy and on the server. The owner account is created once through a token-protected `/setup` page.
- **Password plus passkey, every time.** After the password, you must pass a WebAuthn passkey check (Face ID, Touch ID, Windows Hello or a security key). One-time recovery codes cover a lost device.
- **The database enforces it.** Every table has Row Level Security, forced on, with policies requiring both "this is your row" and "this session passed the passkey check". A stolen password alone reads nothing, even straight from the Supabase API.
- **No secrets in the browser.** The publishable key is safe because of RLS. The secret key is server-only and is used just to store passkeys and record verified sessions.
- **Hardened web app.** A strict CSP with per-request nonces, HSTS, `frame-ancestors 'none'`, no referrer, and server-side validation (zod) on every write. CSV exports are protected against spreadsheet formula injection, and sign-ins and exports go to an audit log.

See [SECURITY.md](SECURITY.md) to report a vulnerability.

## Running your own copy

Pick whichever suits you. Every option is the same app with the same security; the only difference is where it runs.

|                          | Where it runs              | You need                                                  | Best for                                                      |
| ------------------------ | -------------------------- | --------------------------------------------------------- | ------------------------------------------------------------- |
| **A. Fully local**       | Your computer only         | Node 20+, Docker                                          | Trying it out, or keeping your data off the internet entirely |
| **B. Vercel + Supabase** | The cloud (free tiers)     | GitHub, Vercel and Supabase accounts                      | Using it from your phone, anywhere                            |
| **C. Your own server**   | Any machine that runs Node | A server with HTTPS, plus Supabase (cloud or self-hosted) | Running it on hardware you control                            |

Start with the same two steps for all of them:

```bash
git clone https://github.com/vxpzr/money-smart-app && cd money-smart-app   # or your fork
npm install
```

### A. Fully local

Everything (app and database) runs on your computer. Nothing is sent anywhere, except currency codes for exchange rates if you use the trip planner.

1. Install and open [Docker Desktop](https://www.docker.com/products/docker-desktop/). The local database runs inside it.
2. Start the database. The first run downloads Supabase's images, which takes a few minutes. It applies every migration in `supabase/migrations/` for you.
   ```bash
   npm run db:start
   ```
3. Show the local URL and keys:
   ```bash
   npm run db:status -- -o env
   ```
4. Create your settings file and fill it in from that output:
   ```bash
   cp .env.example .env.local
   ```
   - `NEXT_PUBLIC_SUPABASE_URL`: `API_URL` (usually `http://127.0.0.1:54321`)
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: `PUBLISHABLE_KEY` (or `ANON_KEY` on older CLIs)
   - `SUPABASE_SECRET_KEY`: `SECRET_KEY` (or `SERVICE_ROLE_KEY`)
   - `OWNER_EMAIL`: your email. Nothing is ever emailed; it's just your sign-in name.
   - `SETUP_TOKEN`: any long random string, e.g. from `openssl rand -base64 32`
   - Leave `APP_ORIGIN` empty.
5. Run it:
   ```bash
   npm run build && npm start      # or `npm run dev` if you're changing the code
   ```
6. Open **http://localhost:3000/setup**, then follow [Create your account](#create-your-account).

Use `localhost`, not `127.0.0.1` or your computer's network address: passkeys need it.

Day to day, run `npm run db:start` and then `npm start`. `npm run db:stop` shuts the database down and keeps your data. **`npm run db:reset` wipes everything**, so use the export in Settings first. Supabase Studio (a table viewer) is at http://127.0.0.1:54323 while the database is running.

### B. Vercel + Supabase (cloud)

1. **Fork** this repo on GitHub.
2. **Create the database.** Make a new [Supabase](https://supabase.com) project, ideally in the region nearest you. Then apply the migrations in `supabase/migrations/`, oldest first, either way:
   - **CLI:** `npx supabase login`, then `npx supabase link --project-ref <your-project-ref>`, then `npx supabase db push`
   - **SQL editor:** paste each file in filename order and run it
3. **Lock down sign-in.** In **Authentication → Sign In / Providers**:
   - turn **off** "Allow new users to sign up"
   - keep Email on
   - turn on leaked password protection if your plan has it
4. **Deploy.** Import your fork at [vercel.com/new](https://vercel.com/new) and add these environment variables before the first deploy:

   | Variable                               | Value                                                                      |
   | -------------------------------------- | -------------------------------------------------------------------------- |
   | `NEXT_PUBLIC_SUPABASE_URL`             | Supabase → Settings → API                                                  |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_…`                                                         |
   | `SUPABASE_SECRET_KEY`                  | `sb_secret_…`. Tick **Sensitive**, and never prefix it with `NEXT_PUBLIC_` |
   | `OWNER_EMAIL`                          | the one email that may sign in                                             |
   | `SETUP_TOKEN`                          | a long random string, for first run only                                   |

5. **Tie it to your address.** Once it's deployed, add `APP_ORIGIN` with your exact site address (e.g. `https://my-money.vercel.app`, no slash at the end) and redeploy. Passkeys are bound to it.
6. **Set the address in Supabase.** In **Authentication → URL Configuration**, set the Site URL to the same address.
7. Open `https://<your-site>/setup`, then follow [Create your account](#create-your-account).

Every push to your fork's `main` branch then deploys automatically.

### C. Your own server

Run it on any machine with Node 20+ (a VPS, a home server or a Raspberry Pi):

1. Set up a database: either a Supabase cloud project (steps 2–3 of option B), or [self-hosted Supabase](https://supabase.com/docs/guides/self-hosting) with the migrations applied.
2. Put the same variables as option B in `.env.local`, with `APP_ORIGIN` set to your site's address.
3. Build and run it. Keep it running with whatever you prefer, e.g. pm2 or systemd.
   ```bash
   npm run build && npm start   # listens on port 3000; set PORT to change it
   ```
4. Put it behind **HTTPS** with a reverse proxy, e.g. Caddy, nginx or Cloudflare Tunnel. Passkeys and secure cookies need HTTPS on anything other than localhost.

### Create your account

Same for every option:

1. Go to `/setup`, enter your `SETUP_TOKEN`, your `OWNER_EMAIL` and a password (12+ characters, with upper case, lower case and a number).
2. Sign in and register a passkey (Face ID, Touch ID, Windows Hello or a security key).
3. **Save your recovery codes somewhere safe.** They're the only way in if you lose your passkey.
4. Go through onboarding.
5. **Remove `SETUP_TOKEN`** (and redeploy or restart). `/setup` disappears for good.

Passkeys belong to one web address. Moving to a new address means signing in with a recovery code and adding a passkey there.

### Updating

Pull the latest changes (or sync your fork), run `npm install`, and apply any new migrations:

- local: `npm run db:reset` re-applies everything but **wipes data**, so prefer `npx supabase migration up`
- cloud: `npx supabase db push`

Then rebuild or redeploy.

### Checks

`npm run typecheck`, `npm run lint` and `npm test`.

## Stack

Next.js (App Router, server actions), React, TypeScript, Tailwind CSS, Motion, Supabase (Postgres, Auth, RLS), zod and Vitest. Money is stored as integer cents. Currency, locale and timezone are per user, and AUD is the default.

## Notes

The tax, HECS and exchange-rate figures are **estimates for planning**, not financial or tax advice. Exchange rates come from the ECB via [Frankfurter](https://frankfurter.dev); only currency codes are sent.

## Licence

[MIT](LICENSE). Use it, change it, share it.
