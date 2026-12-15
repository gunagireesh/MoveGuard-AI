# Supabase setup

**Status:** the code and SQL are ready and tested against a local PostgreSQL stand-in. They have not been run against a hosted Supabase project, because no project values exist yet. Do the checks at the end before real use.

## 1. Create the project

At <https://supabase.com/dashboard>, create a project in a region near your users. Use a new, empty project.

## 2. Create the tables

In **SQL Editor**, run these files in this order, each one completely:

1. `supabase/migrations/20261215000100_core_schema.sql`
2. `supabase/migrations/20261215000200_security.sql`
3. `supabase/migrations/20261215000300_exercise_library_seed.sql`

Never stop after the first file: the access rules are in the second. The files only add things. They delete nothing.

## 3. Set the addresses

In **Authentication > URL Configuration**:

| Setting | Value |
|---|---|
| Site URL | The address people use, for example `https://your-domain` (`http://localhost:5173` while testing) |
| Redirect URLs | `http://localhost:5173/` and `http://localhost:5173/auth/reset` |
| for phone testing | `https://<your-PC-address>:5173/` and `https://<your-PC-address>:5173/auth/reset` |
| for the real site | `https://your-domain/` and `https://your-domain/auth/reset` |

The app on a phone is the same web app (also when installed to the home screen), so it uses the same https addresses. There is no native app and no `moveguard://` link. If one is built later, its own link must be added here. Supabase recommends exact addresses for a live site: [Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls).

## 4. Sign-in settings

In **Authentication**, keep **Email** on and **Confirm email** on. Set the minimum password length to at least 8. Before inviting real users, set up your own e-mail sender (SMTP) and check Supabase's current limits for its built-in sender.

## 5. Copy the values

From **Project Settings > API Keys** and the project's URL.

`frontend/.env.local` (copy `frontend/.env.example`):

```
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

`backend/.env` (add to the existing file):

```
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
SUPABASE_SECRET_KEY=sb_secret_...
```

The secret key bypasses every access rule. It belongs only in `backend/.env`, which git ignores. The app refuses to start with a secret key in the frontend. The backend uses it only to delete an account when its owner asks. Without it, everything else works and the app says deletion is not set up.

Restart both programs after changing these files.

## 6. Make the first administrator

Register in the app, then run this once in the SQL Editor with your own address:

```sql
update public.profiles set role = 'admin'
where id = (select id from auth.users where email = 'you@example.com');
```

There is no other way to become an administrator. Administrators approve physiotherapist requests. They cannot see patients' records.

## 7. Check it

1. Register with a real address. The confirmation e-mail arrives and its link opens the app signed in.
2. Sign out and in. Use **Forgot password** once.
3. Save a workout. The cloud icon says it is saved. Open the app on a second device: the workout is there.
4. Register a second account. It must not see the first account's workouts.
5. Connect the two with **Profile > Care team**, then stop sharing. The second account loses access at once.
6. Delete the second account in **Profile > Privacy and data**.
7. In the Supabase dashboard, open the security advisor and read any warnings.

## Trying accounts without Supabase

```powershell
cd frontend
npm run test:supabase-server
```

This starts a stand-in at `http://127.0.0.1:54321` with key `sb_publishable_test`. Data is in memory only. It is for tests, never for real people.
