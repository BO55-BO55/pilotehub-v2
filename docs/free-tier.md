# Running on free tiers

Budget: **zero**. No paid plan, add-on, domain or subscription is activated by this project.
Figures below were checked in November 2026 and change over time: re-check the providers'
pricing pages before launch.

## 1. Works on free tiers now

| Need | Service and plan | How the app stays within it |
| --- | --- | --- |
| Database, auth, file storage | Supabase Free (500 MB database, 1 GB storage, 5 GB egress + 5 GB cached egress, 50,000 monthly active users) | Text catalogue is small; PDFs limited to 20 MB each; pages list 20 items at a time; previews load page by page |
| Web hosting | Vercel Hobby (personal, non-commercial; 100 GB transfer) | Public catalogue pages are cached (Cache Components), so most visits do not run a function. Reading a PDF does run one (see the reader note below) |
| Code and CI | GitHub Free | Unit tests, typecheck, lint and the database tests run in GitHub Actions minutes |
| Fonts | Self-hosted (OFL) | No third-party font requests |
| Captcha (planned, Phase 4) | Cloudflare Turnstile (free) | Supabase Auth supports it natively |
| Auth email (planned, Phase 4) | A free SMTP tier (e.g. Resend or Brevo free plans) | Confirmation and password-reset emails only |

## 2. Will need paid infrastructure later

| Trigger | Upgrade |
| --- | --- |
| PDF downloads exceed ~5 GB/month of egress (≈ 12,000 downloads of a 400 KB PDF) | Supabase Pro, or move file delivery to Cloudflare R2 (free egress) behind the same storage adapter |
| The project wants automatic daily backups and no inactivity pause | Supabase Pro |
| The initiative becomes commercial (ads, payments, paid staff work) or needs team seats | Vercel Pro (Hobby is personal and non-commercial) |
| More than a few hundred auth emails a day | Paid SMTP tier |
| Catalogue grows past what Postgres full-text search handles comfortably | A search service (only then) |

## 3. Limitations accepted during the initial phase

- **Inactivity pause.** Supabase Free projects pause after 7 days without traffic. Real visitor
  traffic prevents it; if the site goes quiet (school holidays), the owner un-pauses it from the dashboard.
- **No automatic backups on Free.** Mitigation: a manual export (`supabase db dump`) before every
  migration and at least monthly, stored privately by the owner. Dumps contain personal data:
  never commit them or upload them to public places.
- **Egress ceiling.** If monthly egress approaches the limit, Supabase restricts the project.
  The admin dashboard will show download counts so the owner can see it coming.
- **Single Vercel developer seat.** Hobby has one member; other contributors work through GitHub pull requests.
- **Auth email limits.** Until custom SMTP is connected, Supabase's built-in sender allows only a
  handful of emails per hour: fine for testing, not for public sign-ups.

## 4. The in-site reader and bandwidth

Students read PDFs in the site, and the reader's `/file` route streams each PDF **through Vercel**
(so the browser never learns the Storage address). Consequences, so they are not a surprise:

- Each opening is **one function invocation that streams the whole file** (pdf.js could fetch only the
  pages it needs with byte ranges, but only when the response carries `Content-Length`, which Next removes
  from route-handler responses). The bytes count against **both** Vercel transfer and Supabase egress: a
  400 KB PDF read once is about 400 KB on each, a 20 MB scan (the upload limit) is 20 MB on each, and it
  must arrive before the first page can be drawn.
- Browsers keep what they fetched for five minutes (`private, max-age=300`); nothing is cached on a shared
  cache, because the route is per-document access control.
- Vercel Hobby limits (function duration, 100 GB transfer) are far above current needs; re-check them
  at launch. If large scans become common or reading outgrows the free allowance, the reader can load the
  signed Storage URL directly (Storage sends `Content-Length`, so pdf.js uses byte ranges and fetches only
  the pages shown; the price is that the Storage address becomes visible to the browser and Storage must
  allow the site's origin), or the files can move to Cloudflare R2 behind the same adapter.
- Downloads (`/open?download=1`) are redirects to Storage, so they use Supabase egress only.

## Never traded for cost

Document privacy and account security do not depend on the plan: RLS, private buckets,
signed URLs and audited admin operations work identically on Free and Pro.
