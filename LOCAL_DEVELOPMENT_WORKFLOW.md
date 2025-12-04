# Local Development Workflow

Complete guide for developing and testing the application locally before deploying to Vercel.

## Quick Start

```bash
# Verify your setup
npm run verify:local

# Start both servers
npm run dev:all

# Or start individually:
# Terminal 1: cd apps/backend && npm run dev
# Terminal 2: cd apps/web && npm run dev
```

**Access your app:**
- Frontend: http://localhost:3003
- Backend API: http://localhost:3002

## Prerequisites

- Node.js 18+ installed
- PostgreSQL database (Neon recommended) with connection string
- All environment variables configured (see below)

## Initial Setup

### 1. Install Dependencies

```bash
# Install root dependencies
npm install

# Install backend dependencies
cd apps/backend
npm install

# Install frontend dependencies
cd ../web
npm install
```

### 2. Configure Environment Variables

#### Backend (`apps/backend/.env`)

Required variables:

```bash
# Database (REQUIRED)
NEON_DATABASE_URL=postgresql://user:password@host/database?sslmode=requireser:password@host/database?sslmode=requireser:password@host/database?sslmode=requireser:password@host/database?sslmode=requireser:password@host/database

# Store Configurations (can be empty arrays for testing)
WOOCOMMERCE_STORES_JSON='[]'
SHOPIFY_STORES_JSON='[]'
AMAZON_STORES_JSON='[]'
WALMART_STORES_JSON='[]'

# Email Configuration (REQUIRED)
ALERT_EMAIL_FROM=reports@example.com
ALERT_EMAIL_TO=your-email@example.com
SUMMARY_EMAIL_TO=your-email@example.com

# API Security (REQUIRED - generate with: openssl rand -hex 32)
API_AUTH_TOKEN=your-secure-token-here

# CORS Configuration (for local dev)
CORS_ORIGIN=http://localhost:3003
AWS_REGION=us-west-2
```

#### Frontend (`apps/web/.env.local`)

Required variables:

```bash
# Database (REQUIRED - same as backend)
NEON_DATABASE_URL=postgresql://user:password@host/database?sslmode=requireser:password@host/database?sslmode=requireser:password@host/database?sslmode=requireser:password@host/database?sslmode=requireser:password@host/database

# NextAuth Configuration (REQUIRED)
NEXTAUTH_SECRET=your-secret-here
NEXTAUTH_URL=http://localhost:3003

# API Configuration (points to local backend)
NEXT_PUBLIC_API_BASE_URL=http://localhost:3002

# Encryption Key (REQUIRED - generate with: openssl rand -hex 32)
CREDENTIALS_ENCRYPTION_KEY=your-encryption-key-here

# AI Chat (optional - for local development)
AI_PROVIDER=ollama
OLLAMA_BASE_URL=http://localhost:11434
```

### 3. Generate Secure Tokens

```bash
# Generate API Auth Token
openssl rand -hex 32

# Generate NextAuth Secret
openssl rand -base64 32

# Generate Encryption Key
openssl rand -hex 32
```

### 4. Verify Setup

```bash
npm run verify:local
```

This will check:
- Environment files exist
- Required variables are present
- Ports are available
- Dependencies are installed
- Servers can start (if already running)

## Daily Development Workflow

### Starting Development

**Option 1: Start both servers with one command**
```bash
npm run dev:all
```

**Option 2: Start servers separately (recommended for debugging)**
```bash
# Terminal 1 - Backend
cd apps/backend
npm run dev

# Terminal 2 - Frontend
cd apps/web
npm run dev
```

### Making Changes

- **Frontend changes**: Automatically reload in browser (Next.js hot reload)
- **Backend changes**: Server automatically restarts (tsx watch)
- **Database changes**: Run migrations: `cd apps/backend && npm run migrate`

### Testing Changes

1. **Test in browser**: http://localhost:3003
2. **Test API directly**: 
   ```bash
   curl http://localhost:3002/health
   curl -H "Authorization: Bearer $API_AUTH_TOKEN" http://localhost:3002/health
   ```
3. **Check console**: Browser DevTools (F12) for frontend errors
4. **Check logs**: Terminal output for backend errors

### Stopping Servers

Press `Ctrl+C` in each terminal, or:

```bash
# Kill all development servers
pkill -f "next dev"
pkill -f "tsx watch"
```

## Common Development Tasks

### Run Database Migrations

```bash
cd apps/backend
npm run migrate
```

### Sync Orders from Stores

```bash
cd apps/backend
npm run sync:orders
```

### Import COGS Data

```bash
cd apps/backend
npm run import:cogs
```

### Run Tests

```bash
# Backend tests
cd apps/backend
npm test

# Type checking
npm run typecheck
```

### Build for Production (Local Testing)

```bash
# Build both apps
npm run build:all

# Test production build locally
cd apps/web
npm run build
npm run start
```

## Troubleshooting

### "Port already in use"

```bash
# Find what's using the port
lsof -i :3002
lsof -i :3003

# Kill the process
kill <PID>
```

### "Cannot connect to database"

1. Verify `NEON_DATABASE_URL` is correct
2. Test connection: `psql "$NEON_DATABASE_URL" -c "SELECT 1;"`
3. Check database is running/accessible

### "NEXTAUTH_SECRET is required"

Make sure `apps/web/.env.local` has:
```bash
NEXTAUTH_SECRET=your-secret-here
NEXTAUTH_URL=http://localhost:3003
```

### Frontend can't reach backend

1. Check backend is running: `curl http://localhost:3002/health`
2. Verify `NEXT_PUBLIC_API_BASE_URL=http://localhost:3002` in `.env.local`
3. Check CORS: `CORS_ORIGIN=http://localhost:3003` in backend `.env`

### "Module not found" errors

```bash
# Reinstall dependencies
cd apps/backend && npm install
cd ../web && npm install
```

### Frontend shows old code

```bash
# Clear Next.js cache
cd apps/web
rm -rf .next
npm run dev
```

### Backend won't start

1. Check `apps/backend/.env` exists and has all required variables
2. Check terminal for specific error messages
3. Verify database connection works
4. Check Node.js version: `node --version` (should be 18+)

## Development Tips

1. **Use feature branches**: Work on features without affecting main
   ```bash
   git checkout -b feature/my-feature
   ```

2. **Keep .env files local**: Never commit `.env` or `.env.local` to git

3. **Test locally first**: Verify everything works before pushing

4. **Check logs regularly**: Both terminal output and browser console

5. **Use verification script**: Run `npm run verify:local` when things break

## Quick Reference

### URLs
- Frontend: http://localhost:3003
- Backend API: http://localhost:3002
- Backend Health: http://localhost:3002/health

### Commands
```bash
# Verification
npm run verify:local

# Development
npm run dev:all              # Start both servers
npm run dev:backend          # Start backend only
npm run dev:web              # Start frontend only

# Building
npm run build:all            # Build both apps
npm run build:backend        # Build backend only
npm run build:web            # Build frontend only

# Testing
npm run typecheck            # Type check both apps
cd apps/backend && npm test  # Run backend tests
```

### Ports
- Backend: 3002
- Frontend: 3003

## Next Steps

Once you're happy with local development:
1. Review `PRE_DEPLOYMENT_CHECKLIST.md`
2. Run `npm run pre-deploy` to verify everything
3. Follow `VERCEL_DEPLOYMENT_GUIDE.md` to deploy


