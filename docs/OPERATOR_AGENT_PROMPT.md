# Operator Agent Prompt

A ready-to-paste prompt for an autonomous agent (Claude Code, an SSH-enabled
assistant, a CI bot, etc.) running **on the host that serves
`smtracker.shafie.org`**. It completes the three activation tasks the app code
is already wired for but that require environment/infra access:

1. Run the `token_version` DB migration (enables refresh-token revocation).
2. Activate Cloudflare Turnstile (register captcha).
3. Off-site discoverability: verify Google Search Console + submit the sitemap,
   and prepare backlink/announcement drafts.

Fill in the `<<...>>` placeholders before running, or let the agent discover
them. Everything else is literal.

---

## Prompt (copy from here)

```text
You are an operations agent with shell access on the server that hosts the
Snow Mountain Tracker application (domain: smtracker.shafie.org). The repo is
checked out at <<REPO_PATH, e.g. /opt/snow-mountain-tracker>> and runs via
docker-compose (services: smt_backend, smt_frontend) with a MySQL database.

Work through the three tasks below IN ORDER. After each task, print a short
PASS/FAIL report with the evidence you used to decide. Do NOT move on from a
FAILED task without explaining why. Never print secret values in full — mask
them (e.g. show the last 4 chars). Make a timestamped backup before any
database change. If a required credential or value is missing, STOP that task
and tell me exactly what you need instead of guessing.

=== TASK 1: Database migration (refresh-token revocation) ===
Goal: apply database/migrations/001_add_token_version.sql so the `users` table
has a `token_version` column. Until then, token revocation is a silent no-op.

Steps:
1. Confirm DATABASE_ENABLED=true in backend/.env. If it is false, STOP — the
   app is in mock mode and this migration is unnecessary; report that.
2. Read the MySQL connection details from backend/.env (MYSQL_HOST, MYSQL_USER,
   MYSQL_PASSWORD, MYSQL_DATABASE, MYSQL_PORT).
3. Take a backup first:
     mysqldump -h "$MYSQL_HOST" -P "$MYSQL_PORT" -u "$MYSQL_USER" -p"$MYSQL_PASSWORD" \
       "$MYSQL_DATABASE" users > /tmp/users_backup_$(date +%Y%m%d_%H%M%S).sql
4. Check idempotency — do not re-add the column if it exists:
     SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA='<<MYSQL_DATABASE>>' AND TABLE_NAME='users'
       AND COLUMN_NAME='token_version';
   If it already exists, report PASS (already applied) and skip step 5.
5. Apply the migration:
     mysql -h "$MYSQL_HOST" -P "$MYSQL_PORT" -u "$MYSQL_USER" -p"$MYSQL_PASSWORD" \
       "$MYSQL_DATABASE" < database/migrations/001_add_token_version.sql
6. Verify the column is present with DEFAULT 0 (repeat the query in step 4).
Acceptance: `users.token_version` exists. No app restart is required (the code
reads it defensively), but note that a future logout will now bump the value.

=== TASK 2: Activate Cloudflare Turnstile ===
Goal: turn on the register-form captcha. The code is inert until BOTH a backend
secret and a frontend site key are set.

Steps:
1. Create a Turnstile widget for the domain smtracker.shafie.org. Either:
   a) Via dashboard: Cloudflare → Turnstile → Add site → domain
      smtracker.shafie.org, widget mode "Managed". Copy the Site Key and Secret
      Key; OR
   b) Via API if you have a Cloudflare API token with Turnstile edit scope:
      curl -s -X POST \
        "https://api.cloudflare.com/client/v4/accounts/<<CF_ACCOUNT_ID>>/challenges/widgets" \
        -H "Authorization: Bearer <<CF_API_TOKEN>>" \
        -H "Content-Type: application/json" \
        --data '{"name":"snow-mountain-tracker","domains":["smtracker.shafie.org"],"mode":"managed"}'
      The response contains the sitekey and secret.
2. Set the backend secret in backend/.env (create the line if absent):
      TURNSTILE_SECRET=<<turnstile_secret_key>>
3. Set the frontend site key in frontend/.env.production:
      NEXT_PUBLIC_TURNSTILE_SITE_KEY=<<turnstile_site_key>>
   NEXT_PUBLIC_* values are inlined at build time, so the frontend image must be
   REBUILT, not just restarted.
4. Rebuild & restart:
      docker-compose up -d --build smt_frontend
      docker-compose up -d smt_backend
5. Verify:
   - Load https://smtracker.shafie.org, open the Register modal, confirm the
     Turnstile widget renders.
   - Negative test — the backend must now reject a tokenless register:
       curl -s -o /dev/null -w "%{http_code}" -X POST \
         https://smtracker.shafie.org/api/auth/register \
         -H "Content-Type: application/json" \
         --data '{"name":"t","email":"probe@example.com","password":"abcd1234!"}'
     Expect 400 ("Captcha verification required."). Before activation this
     returned 201/409, so a 400 here confirms the gate is live.
Acceptance: widget renders AND the tokenless register returns 400.

=== TASK 3: Off-site discoverability ===
Goal: get the site verified and its sitemap submitted, and prepare the backlink
outreach that actually drives ranking + LLM citations.

3a. Google Search Console verification:
1. In Google Search Console, add property https://smtracker.shafie.org and
   choose the "HTML tag" method. Copy the content="..." token.
2. Set it in frontend/.env.production:
      NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION=<<token>>
3. Rebuild the frontend (NEXT_PUBLIC_* is build-time):
      docker-compose up -d --build smt_frontend
4. Verify the tag is live:
      curl -s https://smtracker.shafie.org | grep -o 'google-site-verification[^>]*'
   Then click "Verify" in Search Console.
5. Submit the sitemap: Search Console → Sitemaps → add `sitemap.xml`. Confirm it
   fetches https://smtracker.shafie.org/sitemap.xml successfully (should list the
   home, /resorts, /closures, /faq, every /resort/<slug> and /closures/<route>).
   Also ping it:
      curl -s "https://www.google.com/ping?sitemap=https://smtracker.shafie.org/sitemap.xml"

3b. Crawlability sanity checks (report results, fix only code-side issues):
   - curl -s https://smtracker.shafie.org/robots.txt   (allows crawlers + lists sitemap)
   - curl -s https://smtracker.shafie.org/llms.txt       (present)
   - Fetch a resort and a closure page and confirm the <title>, meta
     description and JSON-LD <script type="application/ld+json"> are in the
     server-rendered HTML (not injected only client-side).

3c. Backlink / announcement drafts (do NOT post without my approval):
   Prepare, and save to docs/outreach-drafts.md, short posts tailored to:
   - r/skiing, r/snowboarding, r/Tahoe, r/CaliforniaSkiing (value-first, not spam)
   - Free directory listings (Product Hunt, AlternativeTo, relevant ski-tool lists)
   - A GitHub repo "About"/topics pass for discoverability
   Emphasize the genuinely unique hook: live Caltrans road + chain-control data
   per highway (e.g. "is US-50 / I-80 open"), which competitors don't expose in
   a crawlable form. List each target with a ready-to-send draft, and wait for
   my go-ahead before submitting anything.
Acceptance: property verified, sitemap submitted & fetched OK, drafts saved.

=== FINAL ===
Print a consolidated table: Task | PASS/FAIL | evidence | any follow-ups for me.
```

---

## Notes for the human

- **`NEXT_PUBLIC_*` are build-time.** Any change to the Turnstile site key or the
  Search Console token requires rebuilding the `smt_frontend` image, not just a
  restart. `TURNSTILE_SECRET` is runtime-only (backend) and needs just a
  restart.
- **Turnstile is all-or-nothing per environment.** Setting only the backend
  secret makes register demand a token the UI won't supply (locking out
  signups); setting only the frontend key shows a widget the backend ignores.
  Set both or neither.
- **Backlinks are the real lever** for both Google ranking and LLM
  recommendations — the agent can draft and, where it has credentials, submit
  listings, but genuine community posts should come from you.
