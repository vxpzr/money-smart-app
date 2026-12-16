# Money Smart

**Your own private money tracker.** See where your money goes, never miss a bill, and plan for the things you're saving for. It runs on your own computer or your own free accounts, and only you can ever sign in.

[MIT licence](LICENSE) · Free · No ads, no tracking, no bank logins

---

## What it does

- **Dashboard:** money in and out this month, what's left, and bills coming up.
- **Spending:** add transactions by hand or import your bank's CSV. Set budgets, and get plain-English insights like "Spending is up 30% on last month".
- **Bills and subscriptions:** reminders, a calendar file for your phone, and a fund that saves up for big yearly bills.
- **Pay day planner:** each time you're paid, it shows what goes to bills, what goes to savings, and what's left to spend per day.
- **Savings goals:** including an emergency fund worked out from what your life actually costs.
- **Net worth:** everything you own minus everything you owe, charted over time. Loans show when they'll be paid off.
- **Trips:** budget in the local currency, track deposits, and switch to a "left to spend today" mode while you're away.
- **For Australians:** HECS/HELP projections and a tax time helper (deductions, work-from-home calculator, CSV for your accountant).

Works on your phone, with light and dark themes.

---

## Get started

Choose how you want to run it:

|                                                                             | Where it runs                                       | Cost        | Time    |
| --------------------------------------------------------------------------- | --------------------------------------------------- | ----------- | ------- |
| **[On your computer](#option-1-on-your-computer)**                          | Just your computer; nothing online                  | Free        | ~10 min |
| **[Online with Vercel + Supabase](#option-2-online-with-vercel--supabase)** | The cloud, so you can use it on your phone anywhere | Free tiers  | ~15 min |
| **[On your own server](#option-3-on-your-own-server)**                      | A VPS, home server or Raspberry Pi                  | Your server | ~20 min |

Not sure? Start with **Option 1** to try it. You can move online later.

---

### Option 1: On your computer

**You need:** [Node.js](https://nodejs.org) 20 or newer, [Docker Desktop](https://www.docker.com/products/docker-desktop/) (open and running), and [Git](https://git-scm.com).

**1. Download it**

```bash
git clone https://github.com/vxpzr/money-smart-app
cd money-smart-app
npm install
```

**2. Start the database**

The first time, this downloads a few things, so give it a few minutes.

```bash
npm run db:start
```

**3. Add your settings**

```bash
cp .env.example .env.local
npm run db:status -- -o env
```

Open `.env.local` in any text editor and fill it in using what the second command printed:

| In `.env.local`                        | Put in                                                     |
| -------------------------------------- | ---------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`             | `API_URL` (usually `http://127.0.0.1:54321`)               |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `PUBLISHABLE_KEY` (called `ANON_KEY` on older versions)    |
| `SUPABASE_SECRET_KEY`                  | `SECRET_KEY` (called `SERVICE_ROLE_KEY` on older versions) |
| `OWNER_EMAIL`                          | Your email. It's just your username; nothing gets emailed. |
| `SETUP_TOKEN`                          | Any long random password you make up                       |

Leave `APP_ORIGIN` empty.

**4. Start Money Smart**

```bash
npm run build
npm start
```

**5. Open [http://localhost:3000/setup](http://localhost:3000/setup)** and follow [Your first sign-in](#your-first-sign-in).

> Always use `localhost`, not `127.0.0.1`. Passkeys only work on the address you set them up on.

**Next time,** just run `npm run db:start`, then `npm start`. To shut down, stop the app with Ctrl+C and run `npm run db:stop`. Your data is kept.

---

### Option 2: Online with Vercel + Supabase

**You need:** free accounts on [GitHub](https://github.com), [Supabase](https://supabase.com) and [Vercel](https://vercel.com), plus [Node.js](https://nodejs.org) 20+ on your computer.

**1. Copy the code**

Click **Fork** at the top of this page. That makes your own copy on GitHub. Then download it:

```bash
git clone https://github.com/<your-username>/money-smart-app
cd money-smart-app
npm install
```

**2. Create the database**

1. In Supabase, click **New project**. Pick a region near you and save the database password somewhere.
2. Set up the tables. Your project ref is in the project's URL, `supabase.com/dashboard/project/<ref>`.
   ```bash
   npx supabase login
   npx supabase link --project-ref <your-project-ref>
   npx supabase db push
   ```
3. Go to **Authentication → Sign In / Providers** and turn **off** "Allow new users to sign up".

**3. Put it online**

1. In Vercel, click **Add New → Project** and import your fork.
2. Before you click Deploy, open **Environment Variables** and add these:

   | Name                                   | Where to find it                                             |
   | -------------------------------------- | ------------------------------------------------------------ |
   | `NEXT_PUBLIC_SUPABASE_URL`             | Supabase → **Project Settings → API** → Project URL          |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase → **Project Settings → API Keys** → Publishable key |
   | `SUPABASE_SECRET_KEY`                  | Same page → Secret keys. In Vercel, tick **Sensitive**.      |
   | `OWNER_EMAIL`                          | Your email, the only one that can ever sign in               |
   | `SETUP_TOKEN`                          | Any long random password you make up                         |

3. Click **Deploy** and wait a minute or two.

**4. Finish up**

1. Copy your new site's address, e.g. `https://my-money.vercel.app`.
2. In Vercel, under **Settings → Environment Variables**, add `APP_ORIGIN` set to that address. Leave off the `/` at the end.
3. Go to **Deployments**, click **⋯** on the latest one, then **Redeploy**.
4. In Supabase, go to **Authentication → URL Configuration** and set **Site URL** to the same address.

**5. Open `https://<your-site>/setup`** and follow [Your first sign-in](#your-first-sign-in).

---

### Option 3: On your own server

For people comfortable running a server:

1. Create a database. Either follow step 2 of Option 2 (Supabase cloud) or use [self-hosted Supabase](https://supabase.com/docs/guides/self-hosting), then run `npx supabase db push` against it.
2. Clone this repo onto the server and run `npm install`.
3. Create `.env.local` with the same values as Option 2, plus `APP_ORIGIN` set to your site's `https://` address.
4. Run `npm run build`, then `npm start`. It listens on port 3000; set `PORT` to change it. Keep it running with pm2 or systemd.
5. Put it behind **HTTPS**, using Caddy, nginx or Cloudflare Tunnel. Passkeys won't work without it.
6. Open `/setup` and follow [Your first sign-in](#your-first-sign-in).

---

## Your first sign-in

The same for every option:

1. On the **/setup** page, enter:
   - your `SETUP_TOKEN`
   - your `OWNER_EMAIL`
   - a password: 12+ characters, mixing upper case, lower case and numbers
2. **Sign in** and **add a passkey**: Face ID, Touch ID, Windows Hello, your phone, or a security key.
3. **Save your recovery codes.** Print them or put them in a password manager. They're your only way back in if you lose your passkey.
4. Answer the **welcome questions**: income, accounts, bills and goals. You can change everything later.
5. **Remove `SETUP_TOKEN`** from your settings. On Vercel, redeploy afterwards; elsewhere, restart. The setup page then disappears for good.

That's it. You're in.

**Tip:** on your phone, open your site and choose **Add to Home Screen**. It then opens like an app.

---

## Updating

When a new version comes out:

1. Get the new code. If you forked, click **Sync fork** on GitHub, then `git pull`. If you cloned, just `git pull`.
2. Run `npm install`.
3. Update the database:
   - On your computer: `npx supabase migration up`
   - Online: `npx supabase db push`
4. Restart (`npm run build && npm start`). On Vercel this happens automatically when your fork updates.

Before big updates, it's worth downloading a backup from **Settings → Export JSON**.

---

## Something not working?

| Problem                             | Fix                                                                                                                          |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| "Money Smart is not configured"     | A setting is missing from `.env.local` (or from Vercel). Check all five from the table above.                                |
| `/setup` shows "page not found"     | `SETUP_TOKEN` or `SUPABASE_SECRET_KEY` isn't set, or your account already exists, in which case just go to `/login`.         |
| Passkey says "Something went wrong" | Passkeys only work on the address you made them on. Use a recovery code, then add a new passkey in **Settings**.             |
| Lost your passkey                   | On the sign-in screen, choose **Use a recovery code**. Then add a new passkey and create new recovery codes in **Settings**. |
| `npm run db:start` fails            | Make sure Docker Desktop is open and running, then try again.                                                                |
| "Use the email set in OWNER_EMAIL"  | The email on `/setup` must exactly match `OWNER_EMAIL`.                                                                      |

---

## Is my data safe?

- **Only you can sign in.** Sign-ups are switched off, and only the one email you choose is allowed.
- **A password isn't enough.** Every sign-in also needs your passkey.
- **The database itself enforces this.** Even someone holding your password can't read a single row through the database's own interface.
- **Your data stays yours.** It lives in your database, not ours. There's no tracking, and you can export or delete everything from Settings.

More detail and how to report a problem: [SECURITY.md](SECURITY.md).

The tax, HECS and exchange-rate figures are estimates to help you plan, not financial advice.

---

<sub>Built with Next.js, Supabase and Tailwind. Development: `npm run dev`, `npm test`, `npm run lint`, `npm run typecheck`. MIT licensed.</sub>
