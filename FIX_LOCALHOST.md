# Fix Localhost - Step by Step

## Current Issue
Your servers are running but failing because:
1. **Frontend (port 3000)**: Missing `NEXTAUTH_SECRET` environment variable
2. **Backend (port 3002)**: Likely missing database or other required env vars

## Quick Fix

### Step 1: Stop Current Servers

```bash
# Kill the processes using the ports
kill 4072 96082

# Or kill all Next.js and backend processes
pkill -f "next dev"
pkill -f "tsx watch"
pkill -f "node.*server"
```

### Step 2: Create Backend .env File

```bash
cd apps/backend

# Generate secure tokens
API_TOKEN=$(openssl rand -hex 32)

cat > .env << EOF
# Database (REQUIRED - replace with your database URL)
NEON_DATABASE_URL=postgresql://user:password@host/database?sslmode=requireser:password@host/database?sslmode=requireser:password@host/database?sslmode=requireser:password@host/database?sslmode=requireser:password@host/database

# Store Configurations (empty arrays for now)
WOOCOMMERCE_STORES_JSON='[]'
SHOPIFY_STORES_JSON='[]'
AMAZON_STORES_JSON='[]'
WALMART_STORES_JSON='[]'

# Email Configuration (REQUIRED - use your email)
ALERT_EMAIL_FROM=reports@example.com
ALERT_EMAIL_TO=your-email@example.com
SUMMARY_EMAIL_TO=your-email@example.com

# API Security (REQUIRED)
API_AUTH_TOKEN=${API_TOKEN}

# CORS Configuration
CORS_ORIGIN=http://localhost:3003
AWS_REGION=us-west-2
EOF

echo "✅ Backend .env created with API_TOKEN: ${API_TOKEN}"
```

**⚠️ IMPORTANT:** Replace `NEON_DATABASE_URL` with your actual database connection string!

### Step 3: Create Frontend .env.local File

```bash
cd ../web

# Generate secure tokens
NEXTAUTH_SECRET=$(openssl rand -base64 32)
ENCRYPTION_KEY=$(openssl rand -hex 32)

cat > .env.local << EOF
# Database (REQUIRED - same as backend)
NEON_DATABASE_URL=postgresql://user:password@host/database?sslmode=requireser:password@host/database?sslmode=requireser:password@host/database?sslmode=requireser:password@host/database?sslmode=requireser:password@host/database

# NextAuth Configuration (REQUIRED)
NEXTAUTH_SECRET=${NEXTAUTH_SECRET}
NEXTAUTH_URL=http://localhost:3003

# API Configuration
NEXT_PUBLIC_API_BASE_URL=http://localhost:3002

# Encryption Key (REQUIRED)
CREDENTIALS_ENCRYPTION_KEY=${ENCRYPTION_KEY}
EOF

echo "✅ Frontend .env.local created"
echo "NEXTAUTH_SECRET: ${NEXTAUTH_SECRET}"
```

**⚠️ IMPORTANT:** Replace `NEON_DATABASE_URL` with your actual database connection string!

### Step 4: Restart Servers

**Terminal 1 - Backend:**
```bash
cd apps/backend
npm run dev
```

You should see: `API server listening on port 3002`

**Terminal 2 - Frontend:**
```bash
cd apps/web
npm run dev
```

You should see: `Local: http://localhost:3003`

### Step 5: Test

1. **Backend Health Check:**
   ```bash
   curl http://localhost:3002/health
   ```
   Should return: `{"status":"ok","timestamp":"..."}`

2. **Frontend:**
   Open browser: `http://localhost:3003`

## If You Don't Have a Database Yet

### Quick Database Setup (Neon - Free Cloud Database)

```bash
# Install Neon CLI
npm install -g neonctl

# Login (will open browser)
neonctl auth

# Create project
neonctl projects create --name green-industry-sales-dev --region us-west-2

# Get connection string (copy the output)
neonctl connection-string --project-id <your-project-id>

# Run the schema
psql "<your-connection-string>" -f apps/backend/src/schema.sql
```

Then update both `.env` files with the connection string.

## Troubleshooting

### "Cannot connect to database"
- Verify your `NEON_DATABASE_URL` is correct
- Test: `psql "$NEON_DATABASE_URL" -c "SELECT 1;"`
- Make sure you ran the schema: `psql "$NEON_DATABASE_URL" -f apps/backend/src/schema.sql`

### "Port already in use"
```bash
# Find what's using the port
lsof -i :3002
lsof -i :3003

# Kill it
kill <PID>
```

### Frontend still shows error
1. Make sure `.env.local` is in `apps/web/` (not `apps/web/.env`)
2. Restart the Next.js server (Ctrl+C, then `npm run dev`)
3. Clear Next.js cache: `rm -rf apps/web/.next`

### Backend won't start
1. Check `apps/backend/.env` exists
2. Verify all required variables are set (see error message)
3. Test database connection separately

## Verify Everything Works

```bash
# 1. Check backend
curl http://localhost:3002/health

# 2. Check backend with auth (use your API_AUTH_TOKEN from .env)
curl -H "Authorization: Bearer YOUR_API_TOKEN" http://localhost:3002/health

# 3. Open frontend in browser
open http://localhost:3003
```


