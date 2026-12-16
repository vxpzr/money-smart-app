<div align="center">

<img src=".github/assets/logo.svg" width="96" height="96" alt="Money Smart logo" />

# Money Smart

**Your own private money tracker.**<br />
See where your money goes, never miss a bill, and plan for what you're saving for.

<a href="LICENSE"><img alt="license MIT" src="https://img.shields.io/badge/license-MIT-38c789?style=flat-square" /></a>
<img alt="self-hosted" src="https://img.shields.io/badge/self--hosted-yes-38c789?style=flat-square" />
<img alt="sign-in: passkey" src="https://img.shields.io/badge/sign--in-passkey-38c789?style=flat-square" />
<img alt="Next.js 16" src="https://img.shields.io/badge/Next.js-16-000000?style=flat-square&logo=nextdotjs" />
<img alt="Supabase" src="https://img.shields.io/badge/Supabase-Postgres-3ECF8E?style=flat-square&logo=supabase&logoColor=white" />

[Get started](#-get-started) · [Features](#-what-it-does) · [First sign-in](#-your-first-sign-in) · [Help](#-something-not-working) · [Security](#-is-my-data-safe)

</div>

<br />

> **Free, private, yours.** No ads, no tracking, no bank logins. It runs on your computer or your own free accounts, and only you can ever sign in.

## ✨ What it does

|                                |                                                                                                    |
| ------------------------------ | -------------------------------------------------------------------------------------------------- |
| 📊 **Dashboard**               | Money in and out this month, what's left, and bills coming up                                      |
| 🧾 **Spending**                | Add by hand or import your bank's CSV. Budgets, plus plain-English insights like "up 30% on last month" |
| 🔔 **Bills & subscriptions**   | Reminders, a calendar file for your phone, and a fund that saves up for big yearly bills           |
| 💸 **Pay day planner**         | Each pay split into bills, savings and what's left to spend per day                                |
| 🎯 **Goals**                   | Savings goals, including an emergency fund worked out from what life actually costs you            |
| 📈 **Net worth**               | What you own minus what you owe, charted over time. Loans show when they'll be paid off            |
| ✈️ **Trips**                   | Budget in the local currency, track deposits, and a "left to spend today" mode while you're away   |
| 🇦🇺 **Australian extras**       | HECS/HELP projections and a tax time helper with deductions, work-from-home and a CSV for your accountant |

Works on your phone, with light and dark themes.

## 🚀 Get started

Pick one. Click it to open the steps.

<details>
<summary><b>💻 On your computer</b>: free, nothing online, about 10 minutes</summary>

<br />

**You need:** [Node.js](https://nodejs.org) 20+, [Docker Desktop](https://www.docker.com/products/docker-desktop/) (open and running) and [Git](https://git-scm.com).

**1. Download it**

```bash
git clone https://github.com/vxpzr/money-smart-app
cd money-smart-app
npm install
```

**2. Start the database.** The first run takes a few minutes.

```bash
npm run db:start
```

**3. Add your settings**

```bash
cp .env.example .env.local
npm run db:status -- -o env
```

Open `.env.local` and fill it in from what that printed:

| Setting                                | Value                                                        |
| -------------------------------------- | ------------------------------------------------------------ |
| `NEXT_PUBLIC_SUPABASE_URL`             | `API_URL` (usually `http://127.0.0.1:54321`)                 |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `PUBLISHABLE_KEY` (`ANON_KEY` on older versions)             |
| `SUPABASE_SECRET_KEY`                  | `SECRET_KEY` (`SERVICE_ROLE_KEY` on older versions)          |
| `OWNER_EMAIL`                          | Your email. It's just your username; nothing gets emailed.   |
| `SETUP_TOKEN`                          | Any long random password you make up                         |

Leave `APP_ORIGIN` empty.

**4. Start it**

```bash
npm run build
npm start
```

**5.** Open **[localhost:3000/setup](http://localhost:3000/setup)** and go to [Your first sign-in](#-your-first-sign-in).

> [!TIP]
> Always use `localhost`, not `127.0.0.1`: passkeys only work on the address you set them up on.
> Next time, just run `npm run db:start` and then `npm start`.

</details>

<details>
<summary><b>☁️ Online with Vercel + Supabase</b>: free tiers, use it anywhere, about 15 minutes</summary>

<br />

**You need:** free [GitHub](https://github.com), [Supabase](https://supabase.com) and [Vercel](https://vercel.com) accounts, plus [Node.js](https://nodejs.org) 20+.

**1. Copy the code.** Click **Fork** at the top of this page, then:

```bash
git clone https://github.com/<your-username>/money-smart-app
cd money-smart-app
npm install
```

**2. Create the database**

1. In Supabase, click **New project**. Pick a region near you.
2. Set up the tables. Your project ref is in the dashboard URL, `…/project/<ref>`.
   ```bash
   npx supabase login
   npx supabase link --project-ref <your-project-ref>
   npx supabase db push
   ```
3. Under **Authentication → Sign In / Providers**, turn **off** "Allow new users to sign up".

**3. Put it online**

1. In Vercel, click **Add New → Project** and import your fork.
2. Open **Environment Variables** and add these:

   | Name                                   | Where to find it                                              |
   | -------------------------------------- | ------------------------------------------------------------- |
   | `NEXT_PUBLIC_SUPABASE_URL`             | Supabase → **Project Settings → API** → Project URL           |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase → **Project Settings → API Keys** → Publishable key  |
   | `SUPABASE_SECRET_KEY`                  | Same page → Secret keys. Tick **Sensitive** in Vercel.        |
   | `OWNER_EMAIL`                          | Your email, the only one that can ever sign in                |
   | `SETUP_TOKEN`                          | Any long random password you make up                          |

3. Click **Deploy**.

**4. Finish up**

1. Copy your site's address, e.g. `https://my-money.vercel.app`.
2. In Vercel → **Settings → Environment Variables**, add `APP_ORIGIN` set to that address, with no `/` at the end. Then go to **Deployments → ⋯ → Redeploy**.
3. In Supabase → **Authentication → URL Configuration**, set **Site URL** to the same address.

**5.** Open `https://<your-site>/setup` and go to [Your first sign-in](#-your-first-sign-in).

</details>

<details>
<summary><b>🖥️ On your own server</b>: a VPS, home server or Raspberry Pi</summary>

<br />

1. Create a database: step 2 of the Vercel option, or [self-hosted Supabase](https://supabase.com/docs/guides/self-hosting) with `npx supabase db push`.
2. Clone the repo onto your server and run `npm install`.
3. Create `.env.local` with the same values as the Vercel option, plus `APP_ORIGIN` set to your `https://` address.
4. Run `npm run build`, then `npm start` (port 3000; set `PORT` to change it). Keep it running with pm2 or systemd.
5. Put it behind **HTTPS** with Caddy, nginx or Cloudflare Tunnel. Passkeys need it.
6. Open `/setup` and go to [Your first sign-in](#-your-first-sign-in).

</details>

## 🔑 Your first sign-in

1. On **/setup**, enter your `SETUP_TOKEN`, your `OWNER_EMAIL` and a password (12+ characters, with upper case, lower case and a number).
2. Sign in and **add a passkey**: Face ID, Touch ID, Windows Hello, your phone or a security key.
3. **Save your recovery codes** in a password manager or on paper. They're your way back in if you lose your passkey.
4. Answer the welcome questions: income, accounts, bills and goals. You can change everything later.
5. **Remove `SETUP_TOKEN`**, then redeploy or restart. The setup page disappears for good.

> [!TIP]
> On your phone, open your site and choose **Add to Home Screen**. It then opens like an app.

## 🔄 Updating

```bash
git pull            # if you forked, click "Sync fork" on GitHub first
npm install
npx supabase migration up   # on your computer, or: npx supabase db push (online)
```

Then restart, or let Vercel redeploy automatically. Before a big update, download a backup from **Settings → Export JSON**.

## 🛟 Something not working?

| Problem                             | Fix                                                                                              |
| ----------------------------------- | ------------------------------------------------------------------------------------------------ |
| "Money Smart is not configured"     | A setting is missing. Check all five from the setup table.                                       |
| `/setup` says "page not found"      | `SETUP_TOKEN` or `SUPABASE_SECRET_KEY` isn't set, or your account already exists, so go to `/login`. |
| Passkey says "Something went wrong" | Passkeys only work on the address you made them on. Use a recovery code, then add a new passkey. |
| Lost your passkey                   | Choose **Use a recovery code** when signing in, then add a new passkey in **Settings**.          |
| `npm run db:start` fails            | Open Docker Desktop, wait for it to start, then try again.                                       |

## 🔒 Is my data safe?

- **Only you can sign in.** Sign-ups are off, and only the one email you choose is allowed.
- **A password isn't enough.** Every sign-in also needs your passkey.
- **The database enforces it.** Even with your password, no one can read a single row through the database's own interface.
- **Your data stays yours.** It lives in your database, with no tracking, and you can export or delete everything from Settings.

More in [SECURITY.md](SECURITY.md). Tax, HECS and exchange-rate figures are estimates to help you plan, not financial advice.

<br />

<div align="center">
<sub>Built with Next.js, Supabase and Tailwind · <a href="LICENSE">MIT licence</a></sub>
</div>
