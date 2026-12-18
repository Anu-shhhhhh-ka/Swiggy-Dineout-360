# Deploying Dineout 360 (free)

**Goal:** one public link that judges and friends can open on their phones, with
- the real AI (free Groq/Gemini models),
- real Plan Together links,
- the student test, and
- the private research dashboard.

**What you need:** about 30 minutes and three free accounts — Groq (or Google AI Studio), Supabase and Vercel. No card is needed for Groq or Supabase. Vercel's free Hobby plan is for personal, non-commercial projects, which a student competition entry is.

## Quick path

1. **Free AI key:** go to https://console.groq.com/keys, sign in, create a key and copy it (`gsk_…`).
   - Optional backup: get a Google AI Studio key at https://aistudio.google.com/apikey.
   - If one provider is rate-limited the app tries the next. If all fail, it uses the offline planner and says so.
2. **Supabase:** follow section 1 below.
   - In the SQL Editor, run `0001_research.sql`, then `0002_v4_events.sql`, then `0003_plan_together.sql`.
   - Copy the Project URL and the anon/publishable key.
3. **Vercel:** push this folder to a GitHub repo, then go to https://vercel.com/new and import it. The framework is detected from `vercel.json`.
   - Before deploying, add these **Environment Variables**:
     - `VITE_SUPABASE_URL`
     - `VITE_SUPABASE_ANON_KEY`
     - `GROQ_API_KEY`
     - `GEMINI_API_KEY` (optional)
   - Deploy. The `api/` folder becomes server functions (`/api/health`, `/api/concierge`). The keys stay on the server.
4. **Check:**
   - Open `https://YOUR-SITE/api/health`. It should show `"llm": true, "provider": "Groq"`.
   - In the app, Swiggy AI should show **Live AI • Groq**.
   - In Plan Together, tap **Create invite link** and open the link on another phone.
5. **Before sharing widely:** the site is a Swiggy-branded *concept*. Keep the "concept prototype — not affiliated with Swiggy" labels visible.

Plans expire after 14 days. To clean up, run `select dine.purge_expired();` in the SQL Editor (or schedule it).

## 0. Try it locally first (no accounts needed)

```bash
npm install
npm run dev:backend                      # local stand-in for Supabase: real migration in embedded Postgres, :54321
VITE_SUPABASE_URL=http://localhost:54321 VITE_SUPABASE_ANON_KEY=local-anon-key npm run dev
```

- Student app: http://localhost:5173/
- Admin: http://localhost:5173/research-admin. Sign in as `admin@iitb.ac.in` with code `123456` (local only).
- Partner consoles: http://localhost:5173/partner

`npm run dev` marks your own traffic as *internal*, so it is excluded from metrics. Tick "include internal traffic" in the dashboard to see it.

## 1. Create the Supabase project

1. Go to https://supabase.com → New project. Choose a region near Mumbai, e.g. `ap-south-1`.
2. Open **SQL Editor**, paste and run `supabase/migrations/0001_research.sql`, then `0002_v4_events.sql`, then `0003_plan_together.sql` (in that order).
3. **Authentication → Providers → Email**: keep it enabled. Under **Authentication → Sign In / Up**, turn **off** "Allow new users to sign up". Only invited users can then receive a code.
4. **Authentication → Users → Invite user**: enter your email and accept the invite.
5. Back in the SQL Editor, put yourself on the allowlist:
   ```sql
   insert into research.admins (user_id, email)
     select id, email from auth.users where email = 'you@iitb.ac.in';
   ```
6. **Authentication → URL Configuration**: set Site URL to your deployed URL. Add `https://YOUR-SITE/research-admin` to Redirect URLs.
7. Optional: in **Authentication → Email Templates → Magic Link**, include `{{ .Token }}` so the email shows a 6-digit code as well as the link.
8. **Project Settings → API**: copy the **Project URL** and the **anon / publishable** key. Do **not** copy the service_role / secret key; the app never needs it.

### Check the security yourself (2 minutes)

Run in the SQL Editor:

```sql
set local role anon;
select * from research.events;              -- expect: permission denied for schema research
select public.admin_research_data();        -- expect: permission denied for function admin_research_data
```

Or from a terminal, using the anon key:

```bash
curl -s -X POST "$URL/rest/v1/rpc/admin_research_data" -H "apikey: $ANON" -H "Authorization: Bearer $ANON" -H "Content-Type: application/json" -d '{}'
# → 401 permission denied
```

## 2. Deploy to Vercel

1. Push this folder to a GitHub repo.
2. Vercel → New Project → import the repo. The framework is detected as Vite; `vercel.json` already sets the SPA rewrites and security headers.
3. Add Environment Variables (Production and Preview):
   - `VITE_SUPABASE_URL` = your Project URL
   - `VITE_SUPABASE_ANON_KEY` = the anon / publishable key
4. Deploy.

Your routes:

| URL | Who |
|---|---|
| `https://your-site/` | Students (share this link / QR code) |
| `https://your-site/partner` | Restaurant partner demo accounts |
| `https://your-site/research-admin` | You only |
| `https://your-site/studio` | Team tools: demo stories for the video, pitch deck, guide |

Netlify works too: `public/_redirects` handles SPA routing. Set the same two environment variables.

## 3. Before you share the link

- Open the student link once with `?team=1` (for example `https://your-site/?team=1`) on every device the team will test on. That browser is then marked internal for good.
- Sign in at `/research-admin`. It should say **"No research data collected yet."**
- Do a full run yourself. With "include internal traffic" ticked you should see your own session; with it unticked, the dashboard stays empty.
- Then share the plain link with students.

## 4. During the test

- Use **Refresh** on the dashboard. Filter by date, cohort and completed/incomplete.
- **Findings & export** offers:
  - the research summary (Markdown);
  - aggregated metrics and feedback as CSV;
  - "Send numbers to the pitch deck", which fills the deck at `/studio#/deck` in the same browser.
- Charts have **SVG** download buttons for the slides.

## Data handling notes

- No names, contact details, locations, IPs or AI chat text are stored. Students see this before consenting, and can withdraw consent under "About this research".
- Deletion requests: students can quote the 8-character anonymous ID shown under "About this research". Delete with:
  ```sql
  delete from research.sessions where visitor_id::text like 'abcd1234%';
  ```
  Events, feedback and pre-survey rows are removed with the session (cascade).
- Remove the data after the competition if you don't need it:
  ```sql
  truncate research.events, research.feedback, research.presurvey, research.sessions cascade;
  ```

## Optional: live AI and Dineout MCP

`server/index.mjs` (from v2) is separate from the student test, and the test doesn't need it. It needs a Node host such as Render or Railway, or a port to Vercel Functions. See README → Integrations.
