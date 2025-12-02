# Revenitic Light - Deployment Information

## Production URLs
- **Latest**: https://web-3r9g8luse-makersdarik.vercel.app
- **Aliases**: 
  - https://web-makersdarik.vercel.app
  - https://web-ten-chi-55.vercel.app

## Login Credentials
- **Email**: darikchandler@gmail.com
- **Password**: RHtc014581#

## Environment Variables (Vercel)
The following environment variables are configured in Vercel:
- `NEON_DATABASE_URL` - Connected to Neon database
- `NEXTAUTH_SECRET` - Generated secure secret
- `NEXTAUTH_URL` - Set to production URL

### AI Chat (Required for AI Chat feature)
To enable the AI Chat feature in production, add:
- `AI_PROVIDER` - Set to `groq` (already configured)
- `GROQ_API_KEY` - `REDACTED_GROQ_API_KEY`

**Quick Setup:**
1. Go to Vercel Dashboard → Your Project → Settings → Environment Variables
2. Add `AI_PROVIDER` = `groq` (Production)
3. Add `GROQ_API_KEY` = `REDACTED_GROQ_API_KEY` (Production)
4. Redeploy

**Or use the automated script:**
```bash
cd apps/web
../../scripts/setup-groq-production.sh
```

**Note:** Ollama is local-only and won't work in production. See `GROQ_API_KEY_SETUP.md` for detailed setup instructions.

## Database
- **Users table**: Created and migrated
- **Initial user**: Created successfully (ID: 1)

## Deployment Status
✅ Deployed to Vercel production
✅ Database connected
✅ User account created
✅ Authentication configured

## Next Steps
1. Visit the production URL above
2. Log in with the credentials provided
3. Access the dashboard

## Vercel Project
- **Project ID**: prj_sQ4YIWkcoykTNipdl2crrXbYxTWY
- **Team**: makersdarik
- **Framework**: Next.js

