# Veridian Rx authentication app

This is a standalone Next.js App Router application that demonstrates email/password authentication with Supabase Auth. It lives alongside the existing React/Vite pharmacy app; it does not replace that app or its MongoDB authentication.

Supabase Auth stores and verifies account credentials. Passwords are never stored in this app or in a custom password table. The dashboard is protected by server-verified Supabase sessions and redirects signed-out visitors to the login page.

## Configure Supabase

1. Create or choose a Supabase project.
2. Copy `.env.example` to `.env.local`.
3. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` from the project's API settings. The publishable key is intended for browser use; never use a `service_role` key in this app.
4. Set `NEXT_PUBLIC_SITE_URL` to the app's public origin. For local development, keep `http://localhost:3000`.
5. In Supabase Auth URL Configuration, set the Site URL to the same origin and add `<site-url>/auth/callback` to the Redirect URLs list (for local development, `http://localhost:3000/auth/callback`).
6. Configure Supabase Auth email confirmation as desired. When confirmation is enabled, signup shows a confirmation notice and the email link returns through `/auth/callback`; add the deployed callback URL to the allowlist.

No Supabase project or credentials are provisioned by this repository. Signup and login require the environment values above and an accessible Supabase project.

If authentication reports that Supabase cannot be reached, verify the project URL is the exact URL from Supabase API settings (not the example placeholder), that the project is active, and that your network can reach it. Restart the Next.js server after changing `.env.local`.

## Run locally

From this directory:

```sh
npm install
npm run dev
```

Open `http://localhost:3000`. Unauthenticated users are sent to `/login`; successful signup (when confirmation is disabled) or login redirects to `/dashboard`. With email confirmation enabled, confirm the email first and then sign in.

## Checks

```sh
npm run lint
npm run typecheck
npm run build
```
