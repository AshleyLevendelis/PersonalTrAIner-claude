# Automatic deploys: the one-time setup (11 Dec 2026)

Ashley, 11 Dec 2026: *"can you automate the deploys too"*. Two GitHub workflows now do what he used to run by hand.
They do nothing until the secrets below exist; a run before then fails and says which secret is missing.

| What | When it runs | Where it goes | Needs his tap? |
|---|---|---|---|
| **Migrations** (`.github/workflows/deploy-backend.yml`) | A merge to `main` that changes `supabase/migrations` | TEST at once, then PRODUCTION **only after he approves** | **Yes, one tap** |
| **Edge functions** (same workflow, after the migrations) | A merge to `main` that changes `supabase/functions` | PRODUCTION, every function any commit in the merge changed (a `_shared` change deploys every function that uses it). If the merge also has a migration, the functions wait until his approved PRODUCTION migration has succeeded | No (only the migration's tap, when there is one) |
| **Phone and watch apps** (`.github/workflows/android-release.yml`) | **Nightly, about 02:30 UK time** (03:30 in summer time), only if the app (`src`, `android`, the Capacitor config, packages) changed since the last successful upload | Google Play closed test (phone) and its Wear OS closed test (watch) | No |

Safety built in:

- Every commit in a merge is read, not only the last, so a merge of several commits cannot miss a function.
- Functions only deploy after the function checks pass (`test:functions-parse`, `test:functions-deployable`,
  `test:deploy-path`, `test:auto-deploy`, and the shared-code freshness check).
- A migration that can lose data (DROP TABLE, DROP COLUMN, DELETE FROM, TRUNCATE, a column type change) is **refused**
  unless a commit in that merge carries the line `Allow-Destructive-Migration: <that file's name>`. Nothing is applied
  anywhere when it refuses. Builders add that line only when the deletion is intended and reviewed.
- The production database password is stored on the "production" environment only, so no step can read it until he
  approves. After production, a check confirms TEST and PRODUCTION hold the same migrations.
- The upload key is only ever unpacked inside the build machine's temporary folder and deleted at the end of the run.
- Every workflow can be run by hand from the **Actions** tab with **Dry run** ticked (the default), which does
  everything except the final deploy, apply or upload.
- The laptop commands (`npm run deploy:functions:prod`, `npm run db:push-both`) still work and still ask for
  `yes-production`.

## Things to know before switching it on

0. **DO NOT MAKE THE REPOSITORY PRIVATE WHILE THIS IS HOW IT WORKS (found 22 Dec 2026).** On a personal account GitHub
   offers required reviewers (his tap) for PUBLIC repositories only. Turned private on the free plan, the "production"
   environment's rules and secrets are ignored, so the production database step fails. Turned private on the paid
   personal plan, the secret still works and the tap does NOT, so a merge would change the production database without
   asking him. If the repository is to be private, the approval has to be redesigned FIRST. Read from GitHub's docs
   through a web search (the docs site itself is not reachable from a cloud session): re-check before relying on it.
1. **Version numbers.** CI numbers the phone 100000 + run and the watch 200000 + run. After the first automatic upload,
   a bundle built by hand on the laptop (phone 2, watch 1001) is older and Play will not take it as an update. From then
   on, CI does the uploads.
2. **At most one closed-test build a night**, and none on a night the app did not change, so testers get at most one
   update a day. A build uses about 15 minutes of GitHub Actions time: at most about 450 minutes a month, inside the
   2,000 a private repository gets free. The backend runs take a few minutes each. If minutes ever run out, runs stop
   until the month resets (nothing breaks, they just wait). A failed upload is tried again the next night.
3. **Functions wait for the migration in the same merge.** If a merge has both, the functions go live only once he has
   approved the migration and it has worked, so a function never runs before the column it needs. Until he taps, the
   new functions are not live either. A merge with functions and no migration goes live at once.
4. **The TEST project pauses after a quiet week** (free plan). The migration run then fails at "Could not link". Restore
   it from the Supabase dashboard and re-run the workflow.
5. **The watch's Play track.** The phone goes to `alpha` (the Play Console's built-in Closed testing track) and the
   watch to `wear:alpha` (the Wear OS closed test). If his closed test is a custom track, or Play shows a different name
   for the Wear OS track, set repository **variables** `PLAY_TRACK` / `PLAY_WEAR_TRACK` (same page as secrets, Variables
   tab). Play only accepts API uploads for an app that already has one manual upload; the phone has one. If the watch
   track has never had a manual upload, upload the first watch bundle by hand (download it from a dry run, below).

## The steps (about 30 minutes, all in a browser plus one PowerShell window)

Every secret is typed or pasted **into GitHub's own form only**: never into a chat, an email or a file in the repo.

Where secrets go: GitHub, the repository → **Settings → Secrets and variables → Actions → New repository secret**.

### 1. The "production" environment (do this first)

GitHub → repository → **Settings → Environments → New environment** → name it exactly `production`.

- Tick **Required reviewers**, add himself (AshleyLevendelis). Leave **Prevent self-review** OFF: merges arrive under his
  own account, and with it on he could never approve them.
- **Deployment branches and tags** → Selected branches → add `main`.
- Save.

### 2. Supabase: access token and the two database passwords

- **Access token:** supabase.com → his avatar → **Account preferences → Access Tokens → Generate new token**, name it
  "GitHub deploys". It is shown once. → repository secret **`SUPABASE_ACCESS_TOKEN`**.
- **TEST database password:** Supabase dashboard → project `vswuurrtbzbrgubddefv` → **Project Settings → Database**.
  If he does not have it saved, use **Reset database password** (the app does not use this password, so resetting is
  safe). → repository secret **`TEST_DB_PASSWORD`**.
- **PRODUCTION database password:** same, project `sdkhuczcfnqqimdgfiks`. → **environment** secret, not repository:
  Settings → Environments → `production` → **Add environment secret** → **`PROD_DB_PASSWORD`**.
- **PRODUCTION anon key** (public by design, kept as a secret like Vercel keeps it): project `sdkhuczcfnqqimdgfiks` →
  **Project Settings → API Keys** → the `anon` `public` key. → repository secret **`PROD_SUPABASE_ANON_KEY`**.

### 3. The Android upload key (on his Windows PC)

In PowerShell, from his clone of the repository:

```powershell
Select-String storeFile android\keystore.properties
```

That prints where the key file is (made in the store setup, normally `C:/Users/<him>/personal-trainer-upload.jks`). Then
copy it as text to the clipboard (nothing is shown on screen):

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("$env:USERPROFILE\personal-trainer-upload.jks")) | Set-Clipboard
```

→ paste into repository secret **`ANDROID_KEYSTORE_BASE64`**. Then, from his password manager (or
`android\keystore.properties`):

- **`ANDROID_KEYSTORE_PASSWORD`** — the store password
- **`ANDROID_KEY_ALIAS`** — `upload` (the alias it was made with)
- **`ANDROID_KEY_PASSWORD`** — the key password

The notifications file, the same way:

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("android\app\google-services.json")) | Set-Clipboard
```

→ repository secret **`GOOGLE_SERVICES_JSON_BASE64`**. Afterwards run `Set-Clipboard -Value ' '` to clear the clipboard.

### 4. A Google Play service account (lets GitHub upload to the closed test)

1. **Google Cloud Console** (console.cloud.google.com), any project of his (or a new one, "play-uploads") →
   **APIs & Services → Library** → enable **Google Play Android Developer API**.
2. **IAM & Admin → Service accounts → Create service account**, name "github-play-upload", no roles → Done.
3. Open it → **Keys → Add key → Create new key → JSON**. A file downloads.
4. **Play Console → Users and permissions → Invite new users** → the service account's email (ends in
   `iam.gserviceaccount.com`) → **App permissions** → Personal TrAIner → tick **Release apps to testing tracks** (and
   View app information) → Invite.
5. Open the downloaded JSON in Notepad, select all, copy → repository secret **`PLAY_SERVICE_ACCOUNT_JSON`**. Then delete
   the downloaded file.

### 5. The GitHub app on his phone

Install **GitHub** (App Store / Play Store), sign in. In the app: **Profile → Settings → Notifications** → turn on
push notifications, including **Actions / Deployment reviews**. When a migration waits, he gets a notification: open
it → **Review deployments** → tick `production` → **Approve and deploy**.

### 6. Check each part with a dry run (Actions tab → pick the workflow → Run workflow)

- **Deploy backend**: migrations `always`, functions `all`, functions target `test`, Dry run ticked. The plan is green;
  TEST lists what it would apply (normally nothing); then the run **waits** and his phone buzzes. Approve: PRODUCTION
  lists what it would apply (nothing applied), parity says "PASS: TEST ... and PRODUCTION ... identical", and only then
  the functions step lists the six functions and "TEST (vswuurrtbzbrgubddefv)". Then once more with migrations `skip`
  and Dry run unticked: a real function deploy to TEST, which is safe, straight away with no tap. The log must end
  "Deployed to TEST (vswuurrtbzbrgubddefv): ...".
- **Android release**: Dry run ticked. Two signed bundles appear under **Artifacts** on the run's page, and the log
  says "jar verified" for both and names the two version codes. Then once with Dry run unticked: a new build appears in
  Play Console → Testing → Closed testing (and the Wear OS closed test).

Done looks like: two green dry runs (one approved from his phone), one real TEST function deploy, one build on the closed
test.

## Paste-able summary for Ashley

```
ONE-TIME SETUP FOR AUTOMATIC DEPLOYS (about 30 minutes). Type every secret into GitHub's form only, never into a chat.
GitHub secrets live at: the repository → Settings → Secrets and variables → Actions → New repository secret.

1. GitHub → Settings → Environments → New environment "production" → Required reviewers: you; leave "Prevent
   self-review" OFF; Deployment branches: Selected → main. Save.
2. Supabase → avatar → Account preferences → Access Tokens → Generate ("GitHub deploys") → secret SUPABASE_ACCESS_TOKEN.
3. Supabase TEST project (vswuurrtbzbrgubddefv) → Project Settings → Database → password (Reset if you don't have it;
   safe, the app doesn't use it) → secret TEST_DB_PASSWORD.
4. Supabase PRODUCTION project (sdkhuczcfnqqimdgfiks) → same → put it on the ENVIRONMENT, not the repository:
   Settings → Environments → production → Add environment secret → PROD_DB_PASSWORD.
5. PRODUCTION → Project Settings → API Keys → the anon public key → secret PROD_SUPABASE_ANON_KEY.
6. On your PC, PowerShell in your repo folder:
     Select-String storeFile android\keystore.properties        (shows where your .jks is)
     [Convert]::ToBase64String([IO.File]::ReadAllBytes("$env:USERPROFILE\personal-trainer-upload.jks")) | Set-Clipboard
   Paste → secret ANDROID_KEYSTORE_BASE64. Then secrets ANDROID_KEYSTORE_PASSWORD, ANDROID_KEY_ALIAS (upload),
   ANDROID_KEY_PASSWORD from your password manager.
     [Convert]::ToBase64String([IO.File]::ReadAllBytes("android\app\google-services.json")) | Set-Clipboard
   Paste → secret GOOGLE_SERVICES_JSON_BASE64. Then: Set-Clipboard -Value ' '
7. Google Cloud Console → enable "Google Play Android Developer API" → IAM & Admin → Service accounts → Create
   ("github-play-upload", no roles) → Keys → Add key → JSON. Play Console → Users and permissions → Invite the
   service account's email → Personal TrAIner → "Release apps to testing tracks" + "View app information". Open the
   JSON in Notepad, copy all → secret PLAY_SERVICE_ACCOUNT_JSON. Delete the downloaded file.
8. Install the GitHub app on your phone, sign in, turn on notifications (including deployment reviews).
9. Check: GitHub → Actions → Run workflow (Dry run ticked):
   - Deploy backend (migrations always, functions all, target test): it waits for you → approve on your phone →
     "PASS ... identical", then it lists six functions and TEST.
   - Android release: two bundles under Artifacts, "jar verified" twice.
   Then run "Deploy backend" once with migrations skip and Dry run unticked (a real deploy to TEST, safe), and
   "Android release" once unticked (a build appears in the closed test).

From then on: function changes go live on merge (after your tap if the merge also changes the database); database
changes wait for your tap; phone and watch builds go to the closed test overnight, at most once a night and only when
the app changed. Full notes: docs/handover/auto-deploy-setup.md
```
