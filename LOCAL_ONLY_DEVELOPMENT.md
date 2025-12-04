# Local-Only Development Guide

This guide shows you how to develop and test locally **without pushing to Vercel**.

## ✅ Good News: Your App Already Works Locally!

The application is designed to work locally. It only uses Vercel-specific features when `VERCEL=1` is set (which only happens on Vercel's servers).

## Quick Start - Run Locally

### 1. Start Backend Server

```bash
cd apps/backend
npm run dev
```

**Backend runs on:** `http://localhost:3002`

### 2. Start Frontend Server

```bash
cd apps/web
npm run dev
```

**Frontend runs on:** `http://localhost:3003`

### 3. Access Your App

Open in browser: **http://localhost:3003**

## Environment Variables for Local Development

### Backend (`apps/backend/.env`)

```bash
# Database (REQUIRED)
NEON_DATABASE_URL=postgresql://user:password@host/database?sslmode=requireser:password@host/database?sslmode=requireser:password@host/database?sslmode=requireser:password@host/database?sslmode=requireser:password@host/database

# Store Configurations
WOOCOMMERCE_STORES_JSON='[]'
SHOPIFY_STORES_JSON='[]'
AMAZON_STORES_JSON='[]'
WALMART_STORES_JSON='[]'

# Email Configuration
ALERT_EMAIL_FROM=reports@example.com
ALERT_EMAIL_TO=your-email@example.com
SUMMARY_EMAIL_TO=your-email@example.com

# API Security
API_AUTH_TOKEN=your-secure-token-here

# CORS (points to local frontend)
CORS_ORIGIN=http://localhost:3003
AWS_REGION=us-west-2
```

### Frontend (`apps/web/.env.local`)

```bash
# Database (REQUIRED - same as backend)
NEON_DATABASE_URL=postgresql://user:password@host/database?sslmode=requireser:password@host/database?sslmode=requireser:password@host/database?sslmode=requireser:password@host/database?sslmode=requireser:password@host/database

# NextAuth Configuration
NEXTAUTH_SECRET=your-secret-here
NEXTAUTH_URL=http://localhost:3003

# API Configuration (points to local backend)
NEXT_PUBLIC_API_BASE_URL=http://localhost:3002

# Encryption Key
CREDENTIALS_ENCRYPTION_KEY=your-encryption-key-here

# AI Chat (optional - for local development)
AI_PROVIDER=ollama
OLLAMA_BASE_URL=http://localhost:11434
```

## How It Works Locally

### ✅ What Works Locally:

1. **Full Application** - All features work
2. **Database** - Connects to your Neon/PostgreSQL database
3. **Authentication** - NextAuth works with local URLs
4. **API** - Backend API runs on port 3002
5. **AI Chat** - Can use Ollama locally (or cloud providers)
6. **All Features** - Everything works exactly like production

### 🔒 Vercel Detection:

The app checks `process.env.VERCEL === '1'` to detect Vercel. This is:
- ✅ **`false`** when running locally (even if `NODE_ENV=production`)
- ✅ **`true`** only on Vercel's servers

So you can even test with `NODE_ENV=production` locally and it will still work!

## Prevent Auto-Deployment to Vercel

### Option 1: Work on a Feature Branch (Recommended)

```bash
# Create a feature branch
git checkout -b feature/my-feature

# Work locally, commit as needed
git add .
git commit -m "WIP: working on feature"

# Push to remote (won't auto-deploy if main branch is protected)
git push origin feature/my-feature
```

Vercel only auto-deploys from `main` branch (typically). Feature branches won't trigger deployments.

### Option 2: Disable Vercel Git Integration (Temporary)

If you want to completely disable auto-deployments:

1. Go to Vercel Dashboard
2. Your Project → Settings → Git
3. Disconnect the Git repository (temporarily)
4. Reconnect when you're ready to deploy

**Note:** This is usually not necessary - just use feature branches!

### Option 3: Use `.vercelignore` (If Needed)

Create `.vercelignore` in root to exclude files from deployment (though this doesn't prevent deployments, just what gets deployed).

## Local Development Workflow

### Daily Development:

```bash
# 1. Start backend
cd apps/backend
npm run dev

# 2. Start frontend (new terminal)
cd apps/web
npm run dev

# 3. Open browser
open http://localhost:3003

# 4. Make changes - hot reload works automatically!
```

### Testing Changes:

- **Frontend changes**: Automatically reload in browser
- **Backend changes**: Server restarts automatically
- **Database changes**: Run migrations: `cd apps/backend && npm run migrate`

### Testing Production Build Locally:

```bash
# Build frontend
cd apps/web
npm run build
npm run start

# Frontend will run on port 3000 (or PORT env var)
# Backend still runs on port 3002
```

## Local vs Vercel Differences

| Feature | Local | Vercel |
|---------|------|--------|
| URL | `http://localhost:3003` | `https://your-app.vercel.app` |
| Backend | Port 3002 | API Gateway/Lambda |
| Database | Direct connection | Direct connection (same) |
| AI Chat | Ollama works | Ollama doesn't work (needs cloud) |
| Environment | `.env.local` | Vercel Dashboard |
| Hot Reload | ✅ Yes | ❌ No (needs redeploy) |

## Troubleshooting Local Development

### "Cannot connect to database"

```bash
# Test database connection
psql "$NEON_DATABASE_URL" -c "SELECT 1;"

# If fails, check your NEON_DATABASE_URL in .env files
```

### "Port already in use"

```bash
# Find what's using the port
lsof -i :3002
lsof -i :3003

# Kill the process
kill <PID>
```

### "NEXTAUTH_SECRET is required"

Make sure `apps/web/.env.local` has:
```bash
NEXTAUTH_SECRET=your-secret-here
NEXTAUTH_URL=http://localhost:3003
```

### Frontend can't reach backend

1. Check backend is running: `curl http://localhost:3002/health`
2. Check `NEXT_PUBLIC_API_BASE_URL=http://localhost:3002` in `.env.local`
3. Check CORS: `CORS_ORIGIN=http://localhost:3003` in backend `.env`

## Best Practices for Local Development

1. **Use Feature Branches** - Work on features without affecting main
2. **Test Locally First** - Verify everything works before pushing
3. **Keep .env Files Local** - Never commit `.env` or `.env.local` to git
4. **Use Different Ports** - If conflicts, change ports in `package.json`
5. **Clear Cache When Needed** - `rm -rf apps/web/.next` if issues

## Quick Commands Reference

```bash
# Start both servers (in separate terminals)
cd apps/backend && npm run dev
cd apps/web && npm run dev

# Test backend
curl http://localhost:3002/health

# Test frontend
open http://localhost:3003

# Run migrations
cd apps/backend && npm run migrate

# Sync orders
cd apps/backend && npm run sync:orders

# Run tests
cd apps/backend && npm test
```

## Summary

✅ **You can develop 100% locally** - No need to push to Vercel for testing
✅ **All features work locally** - Database, auth, API, everything
✅ **Use feature branches** - Prevents auto-deployment to Vercel
✅ **Hot reload works** - Changes appear instantly
✅ **Production-like testing** - Can test with `NODE_ENV=production` locally

**Just run `npm run dev` in both directories and start coding!** 🚀


