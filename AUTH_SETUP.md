# Authentication and company approval setup

## 1. Apply migrations
Run these files in Supabase SQL Editor, in order:
1. `supabase/migrations/0001_initial_schema.sql`
2. `supabase/migrations/0002_company_approval_and_auth.sql`

## 2. Configure web environment
Copy `apps/web/.env.example` to `apps/web/.env.local` and set:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`

Do not expose the service-role key in the browser.

## 3. Configure Supabase Auth
In Supabase Dashboard → Authentication → URL Configuration:
- Set Site URL to your local web URL while developing (for example `http://localhost:3000`).
- Add `http://localhost:3000/auth/callback` to Redirect URLs.
- Configure SMTP before inviting real employees or enabling public registrations.
- For production, add your real HTTPS domain and callback URL.

## 4. Create the first RoofCore platform administrator
1. Register your own account through `/auth`.
2. Confirm the email if email confirmation is enabled.
3. Sign in once.
4. In Supabase SQL Editor, find your auth user UUID:
   `select id, email from auth.users;`
5. Insert your UUID into the platform-admin table:
   `insert into public.platform_admins(user_id) values ('YOUR-AUTH-USER-UUID');`
6. Open `/platform/applications` while signed in as that account.

The platform-admin table has no public insert policy. Do not expose service-role credentials to the browser.

## 5. Company approval workflow
1. Applicant registers and confirms their email.
2. Applicant signs in and submits `/company-application`.
3. Application remains pending; no company membership exists yet.
4. Platform admin reviews `/platform/applications`.
5. Approval RPC creates the company and its first owner membership in one transaction.
6. Applicant signs in again and sees the company in `/dashboard`.

## 6. Important production work still required
- Add invitation flow using a server-side Edge Function or Next.js server route with service-role key.
- Add password reset and email-change flows.
- Add CAPTCHA/rate limits and abuse protection to public registration.
- Add proper transactional email templates and company application notifications.
- Tighten role policies for each table, especially worker read/write scope and job assignments.
- Add platform-admin audit logs and approval reason workflows.
- Test SQL migrations and RLS in a staging Supabase project before production.
