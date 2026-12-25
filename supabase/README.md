# Supabase Setup Guide — VyaparVision AI

VyaparVision AI uses **Supabase PostgreSQL, Auth, Storage, and Row Level Security (RLS)**. No Firebase or Firestore is used anywhere in the application.

## 1. Create a Supabase Project

1. Go to [supabase.com](https://supabase.com) and create a new project.
2. Under **Settings → API**, copy:
   - **Project URL** → `SUPABASE_URL`
   - **Publishable / anon key** → `SUPABASE_PUBLISHABLE_KEY`
   - **Service role / secret key** → `SUPABASE_SECRET_KEY` (server-side ONLY)

Configure these values in Google AI Studio **Settings → Secrets** (or your local `.env`). Never commit keys to Git.

## 2. Apply Database Migrations

### Option A: Supabase SQL Editor
1. Open your Supabase Dashboard → **SQL Editor**.
2. Paste the full contents of `supabase/migrations/0001_initial_schema.sql`.
3. Click **Run**.

### Option B: Supabase CLI
```bash
supabase link --project-ref <your-project-ref>
supabase db push
```

## 3. Configure Authentication & OAuth

1. In Supabase Dashboard → **Authentication → URL Configuration**:
   - Set **Site URL** to your deployed `APP_URL`.
   - Add Redirect URL: `<APP_URL>/auth/callback` and `<APP_URL>/reset-password`.
2. Optional Google Sign-In: enable the **Google** provider under **Authentication → Providers** and supply your Google OAuth Client ID and Secret.

## 4. Assign the First Platform Administrator (One-Time Procedure)

No hardcoded administrator credentials exist, and users cannot select the `Platform Admin` role during signup.

To promote an existing verified Supabase user as your first Platform Admin:

1. Ensure the user has signed up and verified their email address in Supabase Auth.
2. Run the following SQL in the **Supabase SQL Editor** (runs with operator privileges):

```sql
INSERT INTO public.platform_admins (user_id, note)
SELECT id, 'Initial platform administrator'
FROM auth.users
WHERE email = 'admin@yourdomain.com'
ON CONFLICT (user_id) DO UPDATE SET is_active = true;
```

3. Log in at `/admin/login` with that user's credentials. All sensitive admin actions are recorded in `public.audit_logs`.
