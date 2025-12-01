# Disable Vercel Deployment Protection

Your app is using **NextAuth with Neon database authentication** (email/password), but Vercel's deployment protection is intercepting requests and showing Vercel's login page instead of your app's login page.

## Quick Fix - Via Vercel Dashboard

1. Go to https://vercel.com/dashboard
2. Select your project: **web**
3. Go to **Settings** → **Deployment Protection**
4. Disable **Vercel Authentication** (SSO Protection)
5. Disable **Password Protection** if enabled
6. Save changes

## Your App's Authentication

Your app uses:
- **NextAuth.js** with email/password authentication
- **Neon database** `users` table for authentication
- Login page at: `/login`
- Credentials: `emdarikchandler@gmail.com` / `RHtc014581#`

Once Vercel protection is disabled, you'll see your app's login page instead of Vercel's login page.

