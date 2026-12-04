# Senica onboarding

A brand onboarding questionnaire for Senica clients, plus a private studio dashboard.

- **`/`** — the client questionnaire (welcome → 10 sections → review → thank you). Answers save as clients go; they can bookmark a private link and finish later.
- **`/admin/`** — your dashboard: submissions with status labels, client detail with private notes, a **Copy brief** export for Notion, a question editor, and settings.

It's plain HTML, CSS and JavaScript (no build step), hosted on **Netlify**, with **Supabase** for the database, file uploads and your login, and **Resend** for the new-submission email.

> **Preview mode:** until step 2 below is done, the app runs in a demo mode that saves everything in your browser only. Handy for clicking around; nothing is sent anywhere.

---

## Setup (about 20 minutes, once)

### 1. Supabase — the database
1. Sign up at [supabase.com](https://supabase.com) and click **New project**.
   - Name: `senica-onboarding`
   - Region: **Sydney** (closest to New Zealand)
   - Choose a database password and keep it somewhere safe.
2. When it's ready, open **SQL Editor → New query**, paste in the whole of [`supabase/schema.sql`](supabase/schema.sql) and click **Run**. You should see "Success". Then do the same with [`supabase/update-sections.sql`](supabase/update-sections.sql).

   **Already set up before December 2026?** Run just `supabase/update-sections.sql` once (SQL Editor → New query → paste → Run). It adds choosing sections, presets and section notes, and is safe to run twice.

### 2. Connect the app to Supabase
1. In Supabase, open **Project Settings → API** (or **Connect**).
2. Copy the **Project URL** and the **anon public** key.
3. In this repository on GitHub, open [`assets/js/config.js`](assets/js/config.js), click the pencil icon, paste the two values in place of the `PASTE_…` text, and **Commit changes**.

   (The anon key is designed to be public — the database rules decide what it can do. Never put the **service_role** key here.)

### 3. Resend — the email alert
1. Sign up at [resend.com](https://resend.com) **using eloise@thebreadcollective.co.nz** (until you verify a domain, Resend can only send to the address you signed up with).
2. Go to **API Keys → Create API key** and copy it.

### 4. Netlify — the website
1. Sign in at [netlify.com](https://netlify.com) → **Add new project → Import an existing project → GitHub** → choose `senica-onboarding`.
2. Leave the build settings empty (no build command, publish directory `.`) and click **Deploy**.
3. Go to **Project configuration → Environment variables** and add:

   | Key | Value |
   |---|---|
   | `SUPABASE_URL` | your Supabase Project URL |
   | `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project Settings → API → **service_role** secret |
   | `RESEND_API_KEY` | the key from step 3 |

4. **Deploys → Trigger deploy** so the variables take effect.
5. Optional: **Domain management → Add a domain** to use something like `start.senica.co.nz` (connecting your own domain is free; you pay your registrar for the domain itself).

### 5. Your dashboard login
1. Supabase → **Authentication → Users → Add user → Create new user**: your email and a password, tick **Auto Confirm User**.
2. Supabase → **SQL Editor**, run (with your email):
   ```sql
   insert into public.admins (user_id)
   select id from auth.users where email = 'eloise@thebreadcollective.co.nz';
   ```
3. Supabase → **Authentication → URL Configuration**: set **Site URL** to your Netlify address (e.g. `https://senica-onboarding.netlify.app`) so password-reset emails link back correctly.
4. Supabase → **Authentication → Sign In / Providers**: turn **off** "Allow new users to sign up".
5. Visit `your-site/admin/` and sign in.

### 6. Keep the free database awake
Supabase pauses free projects after a week with no activity. A free daily check prevents that:
1. Sign up at [cron-job.org](https://cron-job.org) → **Create cronjob**.
2. URL: `https://YOUR-PROJECT.supabase.co/rest/v1/rpc/ping` — schedule: **every day**.
3. **Advanced**: request method **POST**, and add two headers:
   - `apikey`: your anon public key
   - `Content-Type`: `application/json`
4. Save, then **Test run** — it should answer `"ok …"`.

(Or upgrade Supabase to Pro, which never pauses.)

---

## Day to day
- **Send clients** your site address (Dashboard → **Copy questionnaire link**). Clients pick which of the optional sections they want after *About you*: Tone of voice, Inspiration, Visual direction, and Systems & processes. Every other section is always included. Turn the picker off in Settings.
- **New client link** (Submissions page) makes a private link with just the sections that client needs: start from a preset such as *Brand refresh*, tick or untick sections, and optionally let them add more. On a client's page, **+ Add a section** adds more later.
- **New submission** → you get an email with a button straight to that client.
- **Status labels**: New → Reviewing → Proposal sent → Active → Archived. Clients still filling it in show as *In progress*.
- **Copy brief** on a client page copies everything — headings, answers and your private notes at the end — ready to paste into Notion.
- **Questions** page: reword, reorder, add or delete questions and sections, edit word lists and sliders, mark questions as required, or show them to new brands / refreshes only. Click **Publish changes**. Answers clients already gave are never lost.
- **Settings**: where alerts go, the contact email shown on the thank-you page, whether clients can pick their sections, which sections are always included, and your presets.
- **Notes on this section**: every section ends with an optional notes box for the client. Their notes show on the review screen, the client page and in every export.
- If you've edited the questions in the **Questions** page before, the new *Systems & processes* section won't appear automatically — click **Reset** there to get the new defaults (this replaces your edits), or add the section yourself.

## Files
```
index.html                    client questionnaire
admin/index.html              studio dashboard
assets/js/config.js           your Supabase URL + public key
assets/js/questions-default.js  the original question list
assets/js/client.js           questionnaire logic
assets/js/admin.js            dashboard logic
assets/js/backend.js          data layer (Supabase or demo mode)
assets/css/                   styles (Grove Sky palette)
assets/img/                   logo and wheat illustrations
netlify/functions/            new-submission email
supabase/schema.sql           database, security rules and storage
supabase/update-sections.sql  adds choosing sections, presets and section notes
```

## Privacy
Client answers and files are stored in Supabase (Sydney). Clients can only reach their own answers through their private link; uploaded files are private and only visible to you. The welcome screen tells clients their answers are stored securely in Australia.
