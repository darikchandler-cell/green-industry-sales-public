# Quick Start - Fix Localhost Issues

## Problem: Localhost Not Working

The most common issues are:
1. Missing `.env` files (required for the app to start)
2. Servers not running
3. Wrong ports or configuration

## Step-by-Step Fix

### 1. Stop Any Running Servers

```bash
# Kill any existing Next.js processes
pkill -f "next dev"

# Kill any backend processes
pkill -f "tsx watch"
```

### 2. Create Backend Environment File

Create `apps/backend/.env`:

```bash
cd apps/backend
cat > .env << 'EOF'
# Database (REQUIRED - replace with your actual database URL)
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

# API Security (REQUIRED - generate a secure token)
API_AUTH_TOKEN=$(openssl rand -hex 32)

# CORS Configuration
CORS_ORIGIN=http://localhost:3003
AWS_REGION=us-west-2
EOF
```

**Important:** Replace the database URL and email addresses with your actual values!

### 3. Create Frontend Environment File

Create `apps/web/.env.local`:

```bash
cd ../web
cat > .env.local << 'EOF'
# Database (REQUIRED - same as backend)
NEON_DATABASE_URL=postgresql://user:password@host/database?sslmode=requireser:password@host/database?sslmode=requireser:password@host/database?sslmode=requireser:password@host/database?sslmode=requireser:password@host/database

# NextAuth Configuration (REQUIRED)
NEXTAUTH_SECRET=$(openssl rand -base64 32)
NEXTAUTH_URL=http://localhost:3003

# API Configuration
NEXT_PUBLIC_API_BASE_URL=http://localhost:3002

# Encryption Key (REQUIRED - generate a secure key)
CREDENTIALS_ENCRYPTION_KEY=$(openssl rand -hex 32)
EOF
```

**Important:** Replace the database URL with your actual value!

### 4. Generate Secure Tokens

Run these commands to generate secure tokens:

```bash
# Generate API Auth Token
echo "API_AUTH_TOKEN=$(openssl rand -hex 32)"

# Generate NextAuth Secret
echo "NEXTAUTH_SECRET=$(openssl rand -base64 32)"

# Generate Encryption Key
echo "CREDENTIALS_ENCRYPTION_KEY=$(openssl rand -hex 32)"
```

Copy the output and add them to your `.env` files.

### 5. Start Backend Server

```bash
cd apps/backend
npm run dev
```

**Expected output:**
```
API server listening on port 3002
```

If you see errors, check:
- Is `NEON_DATABASE_URL` set correctly?
- Can you connect to the database? Test with: `psql "$NEON_DATABASE_URL" -c "SELECT 1;"`
- Are all required environment variables set?

### 6. Start Frontend Server (in a new terminal)

```bash
cd apps/web
npm run dev
```

**Expected output:**
```
▲ Next.js 14.x.x
- Local:        http://localhost:3003
```

### 7. Test the Servers

**Test Backend:**
```bash
curl http://localhost:3002/health
```

Should return: `{"status":"ok","timestamp":"..."}`

**Test Frontend:**
Open in browser: `http://localhost:3003`

## Common Errors & Fixes

### Error: "NEON_DATABASE_URL environment variable is required"

**Fix:** Make sure `apps/backend/.env` exists and has `NEON_DATABASE_URL` set.

### Error: "Cannot connect to database"

**Fix:** 
1. Verify your database URL is correct
2. Test connection: `psql "$NEON_DATABASE_URL" -c "SELECT 1;"`
3. Make sure database is running (if local) or accessible (if cloud)

### Error: "Port 3002 already in use"

**Fix:**
```bash
# Find what's using the port
lsof -i :3002

# Kill the process (replace PID with actual process ID)
kill -9 <PID>
```

### Error: "Port 3003 already in use"

**Fix:**
```bash
# Find what's using the port
lsof -i :3003

# Kill the process
kill -9 <PID>
```

### Frontend shows "Cannot connect to API"

**Fix:**
1. Make sure backend is running on port 3002
2. Check `NEXT_PUBLIC_API_BASE_URL=http://localhost:3002` in `apps/web/.env.local`
3. Test backend directly: `curl http://localhost:3002/health`

### "Module not found" or build errors

**Fix:**
```bash
# Reinstall dependencies
cd apps/backend && npm install
cd ../web && npm install
```

## Quick Test Commands

```bash
# Check if ports are in use
lsof -i :3002
lsof -i :3003

# Check if servers are running
ps aux | grep "next dev"
ps aux | grep "tsx watch"

# Test backend health
curl http://localhost:3002/health

# Test backend with auth (replace TOKEN with your API_AUTH_TOKEN)
curl -H "Authorization: Bearer YOUR_TOKEN" http://localhost:3002/health
```

## Still Not Working?

1. **Check server logs** - Look at the terminal where you ran `npm run dev`
2. **Check browser console** - Open DevTools (F12) and check for errors
3. **Verify environment variables** - Make sure `.env` files are in the correct locations:
   - `apps/backend/.env`
   - `apps/web/.env.local`
4. **Check file permissions** - Make sure you can read the `.env` files

## Need a Database?

If you don't have a database yet:

### Option 1: Neon (Cloud - Recommended)
```bash
# Install Neon CLI
npm install -g neonctl

# Create project
neonctl projects create --name green-industry-sales-dev

# Get connection string
neonctl connection-string --project-id <your-project-id>

# Run schema
psql "$NEON_DATABASE_URL" -f apps/backend/src/schema.sql
```

### Option 2: Local PostgreSQL
```bash
# Create database
createdb green_industry_sales

# Run schema
psql green_industry_sales -f apps/backend/src/schema.sql

# Update .env with:
# NEON_DATABASE_URL=postgresql://user:password@host/database?sslmode=requireser:password@host/database?sslmode=requireser:password@host/database?sslmode=requireser:password@host/database?sslmode=requirest/green_industry_sales
```


