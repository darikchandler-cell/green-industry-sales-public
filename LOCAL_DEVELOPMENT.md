# Local Development Guide

This guide explains how to run the Green Industry Sales platform locally on your machine.

## Prerequisites

Before you begin, ensure you have the following installed:

- **Node.js 18+** - [Download](https://nodejs.org/)
- **PostgreSQL 14+** or **Neon Database** - [Neon Signup](https://neon.tech) (recommended for cloud database)
- **Git** - For version control

### Optional Tools

- **Neon CLI** (if using Neon): `npm install -g neonctl` or `brew install neonctl`
- **AWS CLI** (if testing AWS integrations): `aws configure`

## Quick Start

### 1. Install Dependencies

From the project root:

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

### 2. Set Up Database

#### Option A: Using Neon (Cloud Database - Recommended)

```bash
# Create a Neon project (if you don't have one)
neonctl projects create --name green-industry-sales-dev --region us-west-2

# Get your connection string
neonctl connection-string --project-id <your-project-id>

# Run the schema
psql "$NEON_DATABASE_URL" -f apps/backend/src/schema.sql
```

#### Option B: Using Local PostgreSQL

```bash
# Create database
createdb green_industry_sales

# Run schema
psql green_industry_sales -f apps/backend/src/schema.sql
```

### 3. Configure Environment Variables

#### Backend Environment (`apps/backend/.env`)

Create `apps/backend/.env` with the following:

```bash
# Database (required)
NEON_DATABASE_URL=postgresql://user:password@host/database?sslmode=requireser:password@host/database?sslmode=requireser:password@host/database?sslmode=requireser:password@host/database?sslmode=requireser:password@host/database

# Store Configurations (JSON arrays)
# WooCommerce Stores
WOOCOMMERCE_STORES_JSON='[
  {
    "code": "store-1",
    "name": "My Store",
    "baseUrl": "https://example.com",
    "consumerKey": "ck_...",
    "consumerSecret": "cs_..."
  }
]'

# Shopify Stores (empty array if none)
SHOPIFY_STORES_JSON='[]'

# Amazon Stores (empty array if none)
AMAZON_STORES_JSON='[]'

# Walmart Stores (empty array if none)
WALMART_STORES_JSON='[]'

# Email Configuration (required)
ALERT_EMAIL_FROM=reports@yourdomain.com
ALERT_EMAIL_TO=your-email@example.com
SUMMARY_EMAIL_TO=your-email@example.com

# API Security (required - generate a secure random token)
API_AUTH_TOKEN=your-secure-random-token-here

# AWS Configuration (optional for local dev)
AWS_REGION=us-west-2
CORS_ORIGIN=http://localhost:3003

# Optional: Shippo Integration
SHIPPO_API_KEY=shippo_api_key_here

# Optional: Stripe Integration
STRIPE_API_KEY=sk_test_...
```

**Generate a secure API token:**
```bash
# Using Node.js
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# Or using OpenSSL
openssl rand -hex 32
```

#### Frontend Environment (`apps/web/.env.local`)

Create `apps/web/.env.local` with:

```bash
# Database (required - same as backend)
NEON_DATABASE_URL=postgresql://user:password@host/database?sslmode=requireser:password@host/database?sslmode=requireser:password@host/database?sslmode=requireser:password@host/database?sslmode=requireser:password@host/database

# NextAuth Configuration (required)
NEXTAUTH_SECRET=your-nextauth-secret-here
NEXTAUTH_URL=http://localhost:3003

# API Configuration (optional - defaults to localhost:3002)
NEXT_PUBLIC_API_BASE_URL=http://localhost:3002

# Encryption Key (required - must match backend if using credential encryption)
CREDENTIALS_ENCRYPTION_KEY=your-encryption-key-here

# AI Chat (optional)
AI_PROVIDER=groq
GROQ_API_KEY=your-groq-api-key-here

# Or use Ollama for local AI (local only)
# AI_PROVIDER=ollama
# OLLAMA_BASE_URL=http://localhost:11434
```

**Generate NextAuth secret:**
```bash
# Using Node.js
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"

# Or using OpenSSL
openssl rand -base64 32
```

### 4. Run the Application

#### Terminal 1: Backend API

```bash
cd apps/backend
npm run dev
```

The backend API will be available at `http://localhost:3002`

#### Terminal 2: Frontend Web App

```bash
cd apps/web
npm run dev
```

The frontend will be available at `http://localhost:3003`

### 5. Verify Setup

#### Test Backend API

```bash
# Health check
curl http://localhost:3002/health

# With authentication
curl -H "Authorization: Bearer your-api-token" \
  http://localhost:3002/health
```

#### Test Frontend

1. Open `http://localhost:3003` in your browser
2. You should see the login page or dashboard
3. If you need to create a user, run:

```bash
cd apps/web
npm run create-user
```

## Common Development Tasks

### Sync Orders from Stores

```bash
cd apps/backend
npm run sync:orders
```

This will:
- Connect to all configured stores
- Fetch orders since last sync (or all orders on first run)
- Normalize SKUs
- Store orders and items in database
- Update sync checkpoints

### Run Database Migrations

```bash
cd apps/backend
npm run migrate
```

### Import COGS Data

```bash
cd apps/backend
npm run import:cogs
```

### Send Test Email

```bash
cd apps/backend
npm run send:test
```

### Run Tests

```bash
# Backend tests
cd apps/backend
npm test

# Watch mode
npm run test:watch

# With coverage
npm run test:coverage
```

### Type Checking

```bash
# From root
npm run typecheck

# Or individually
cd apps/backend && npm run typecheck
cd apps/web && npm run typecheck
```

## Project Structure

```
sales-data/
├── apps/
│   ├── backend/          # Express API server
│   │   ├── src/
│   │   │   ├── api/      # API routes
│   │   │   ├── sync/     # Order sync logic
│   │   │   ├── sources/  # Store integrations
│   │   │   └── ...
│   │   └── package.json
│   └── web/              # Next.js frontend
│       ├── app/          # Next.js App Router
│       ├── components/   # React components
│       └── package.json
├── scripts/              # Setup and deployment scripts
└── package.json          # Root workspace config
```

## Troubleshooting

### Backend won't start

1. **Check environment variables:**
   ```bash
   cd apps/backend
   cat .env
   ```
   Ensure all required variables are set.

2. **Check database connection:**
   ```bash
   psql "$NEON_DATABASE_URL" -c "SELECT 1;"
   ```

3. **Check port availability:**
   ```bash
   lsof -i :3002
   ```

### Frontend won't start

1. **Check environment variables:**
   ```bash
   cd apps/web
   cat .env.local
   ```

2. **Check port availability:**
   ```bash
   lsof -i :3003
   ```

3. **Clear Next.js cache:**
   ```bash
   cd apps/web
   rm -rf .next
   npm run dev
   ```

### Database connection errors

1. **Verify connection string format:**
   ```
   postgresql://user:password@host/database?sslmode=requireser:password@host/database?sslmode=requireser:password@host/database?sslmode=requireser:password@host/database?sslmode=requireser:password@host:port/database
   ```

2. **Test connection:**
   ```bash
   psql "$NEON_DATABASE_URL" -c "SELECT version();"
   ```

3. **Check if database exists:**
   ```bash
   psql "$NEON_DATABASE_URL" -c "\l"
   ```

### API authentication errors

1. **Verify API token matches:**
   - Check `apps/backend/.env` has `API_AUTH_TOKEN`
   - Use the same token in your API requests

2. **Test with curl:**
   ```bash
   curl -H "Authorization: Bearer $API_AUTH_TOKEN" \
     http://localhost:3002/health
   ```

## Development Workflow

### Making Changes

1. **Backend changes:**
   - Edit files in `apps/backend/src/`
   - The dev server (`npm run dev`) will auto-reload
   - TypeScript errors will show in terminal

2. **Frontend changes:**
   - Edit files in `apps/web/`
   - Next.js will hot-reload automatically
   - Check browser console for errors

### Running Scripts

All backend scripts are in `apps/backend/package.json`:

- `npm run dev` - Start development server
- `npm run sync:orders` - Sync orders from all stores
- `npm run migrate` - Run database migrations
- `npm run test` - Run tests
- `npm run build` - Build for production

## Next Steps

1. **Set up store integrations:**
   - Add your WooCommerce, Shopify, Amazon, or Walmart credentials
   - Test with `npm run sync:orders`

2. **Create initial user:**
   ```bash
   cd apps/web
   npm run create-user
   ```

3. **Explore the API:**
   - Visit `http://localhost:3002/health`
   - Check `README.md` for API endpoints

4. **View the dashboard:**
   - Visit `http://localhost:3003`
   - Log in and explore the interface

## Additional Resources

- **Main README**: See `README.md` for architecture and API documentation
- **Database Schema**: See `apps/backend/src/schema.sql`
- **API Routes**: See `apps/backend/src/api/routes/`
- **Deployment**: See deployment documentation in project root

## Security Notes

⚠️ **Important for Local Development:**

- Never commit `.env` or `.env.local` files to git
- Use different API tokens and secrets for local vs production
- The encryption key should be different in development
- Test with sandbox/test credentials when possible

## Getting Help

If you encounter issues:

1. Check the troubleshooting section above
2. Review error messages in terminal/console
3. Check database connection and schema
4. Verify all environment variables are set correctly
5. Review the main `README.md` for architecture details

