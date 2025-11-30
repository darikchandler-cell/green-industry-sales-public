# Green Industry Sales - Multi-Channel Sales Intelligence Platform

A comprehensive sales intelligence platform that aggregates order data from multiple e-commerce channels (WooCommerce, Shopify, Amazon, Walmart), normalizes SKUs, tracks versioned COGS/price history, and provides analytics and reporting.

## Features

- **Multi-Channel Integration**: Syncs orders from WooCommerce, Shopify, Amazon SP-API, and Walmart Marketplace
- **SKU Normalization**: Automatically normalizes SKUs (e.g., `P2C-400` and `P2C400` treated as the same)
- **Versioned COGS & Price History**: Track cost and price changes over time for accurate profit calculations
- **Comprehensive Sales Data**: Captures all essential order information:
  - Order ID, order number, date ordered
  - Customer name and email
  - Shipping location (country, state, city, postcode)
  - Item titles, quantities, prices
  - Order totals and status
- **Unique IDs & Foreign Keys**: All tables have unique UUIDs and proper foreign key relationships for data integrity
- **Secure API**: RESTful API with Bearer token authentication
- **Daily Summary Emails**: Automated dark-themed email reports
- **Web Dashboard**: Next.js frontend for querying metrics and searching SKUs

## Architecture

- **Backend**: TypeScript/Node.js with Express API
- **Database**: Neon (Postgres) with materialized views for performance
- **Deployment**: AWS Lambda functions for sync jobs, API Gateway for REST API
- **Frontend**: Next.js 14+ with Tailwind CSS
- **Security**: All secrets in environment variables, parameterized SQL queries, API token authentication

## Prerequisites

- Node.js 18+
- Neon Postgres database (or any Postgres 14+)
- AWS Account with SES configured
- Store API credentials (WooCommerce, Shopify, Amazon, Walmart)
- Neon CLI: `npm install -g neonctl` or `brew install neonctl`
- AWS CLI: `aws configure`

## Quick Setup

### 1. Database Setup (Neon)

```bash
# Run the setup script
./scripts/setup-neon.sh

# Or manually:
neonctl projects create --name green-industry-sales --region us-west-2
# Get connection string
neonctl connection-string --project-id <project-id>
# Run schema
psql "$NEON_DATABASE_URL" -f apps/backend/src/schema.sql
```

### 2. AWS Resources Setup

```bash
# Run the setup script
./scripts/setup-aws.sh

# This creates:
# - S3 bucket for Lambda deployments
# - IAM role with SES, S3 permissions
# - EventBridge rules for scheduled tasks
```

### 3. Install Dependencies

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

### 4. Environment Variables

Create `.env` files in `apps/backend/` and `apps/web/`:

#### `apps/backend/.env`

```bash
# Database
NEON_DATABASE_URL=postgresql://user:password@host/database?sslmode=requireser:password@host/database?sslmode=requireser:password@host/database?sslmode=requireser:password@host/database?sslmode=requireser:pass@host/dbname

# WooCommerce Stores (JSON array)
WOOCOMMERCE_STORES_JSON='[
  {
    "code": "smart-sprinkler",
    "name": "Smart Sprinkler Supply",
    "baseUrl": "https://smartsprinklergenius.com",
    "consumerKey": "ck_redacted4bbb06b9",
    "consumerSecret": "cs_redactedc142b78f"
  }
]'

# Shopify Stores (JSON array)
SHOPIFY_STORES_JSON='[]'

# Amazon Stores (JSON array)
AMAZON_STORES_JSON='[]'

# Walmart Stores (JSON array)
WALMART_STORES_JSON='[]'

# Email Configuration
ALERT_EMAIL_FROM=noreply@yourdomain.com
ALERT_EMAIL_TO=admin@yourdomain.com,ops@yourdomain.com
SUMMARY_EMAIL_TO=coo@yourdomain.com,sales@yourdomain.com

# API Security
API_AUTH_TOKEN=your-secure-random-token-here

# AWS Configuration
AWS_REGION=us-west-2
CORS_ORIGIN=http://localhost:3000
```

#### `apps/web/.env.local`

```bash
NEXT_PUBLIC_API_BASE_URL=http://localhost:3001
```

### 5. Local Development

#### Backend API

```bash
cd apps/backend
npm run dev
```

API will be available at `http://localhost:3001`

#### Frontend

```bash
cd apps/web
npm run dev
```

Frontend will be available at `http://localhost:3000`

### 6. Test Order Sync

```bash
cd apps/backend
npm run sync:orders
```

This will:
1. Connect to all configured stores
2. Fetch orders since last sync (or all orders on first run)
3. Normalize SKUs
4. Store orders and items in database
5. Update sync checkpoints

## Database Schema

The schema includes:
- **Unique IDs**: All tables have both `id` (serial) and `uuid` (UUID v4) for tracking
- **Foreign Keys**: Proper relationships with `ON DELETE CASCADE` or `ON DELETE RESTRICT` as appropriate
- **SKU Catalog**: Uses `id` as primary key, `normalized_sku` as unique identifier
- **Order Items**: References both `orders.id` and `sku_catalog.normalized_sku` via foreign keys
- **Indexes**: Optimized for common query patterns

## API Endpoints

All endpoints require `Authorization: Bearer <API_AUTH_TOKEN>` header.

### Health Check

```
GET /health
```

### Orders

```
GET /orders?from=2024-01-01&to=2024-01-31&storeId=1&sku=P2C400&limit=100&offset=0
```

Returns paginated list of orders with all items. Includes:
- Order ID, number, date, customer info, location
- Items with titles, quantities, prices

```
GET /orders/:orderId
```

Get single order with all items.

### Metrics

```
GET /metrics/summary?from=2024-01-01&to=2024-01-31
```

Get sales summary with totals and top SKUs.

```
GET /metrics/sku/:normalizedSku?from=2024-01-01&to=2024-01-31
```

Get per-SKU metrics and time series.

### SKU Search

```
GET /sku/search?q=P2C&limit=50
```

Search SKUs by normalized/raw SKU or title.

```
GET /sku/:normalizedSku
```

Get SKU details with aggregated stats.

## Example API Calls

### Using curl

```bash
# Get orders
curl -H "Authorization: Bearer your-token" \
  "http://localhost:3001/orders?from=2024-01-01&to=2024-01-31"

# Search SKUs
curl -H "Authorization: Bearer your-token" \
  "http://localhost:3001/sku/search?q=P2C"

# Get metrics
curl -H "Authorization: Bearer your-token" \
  "http://localhost:3001/metrics/summary?from=2024-01-01&to=2024-01-31"
```

## AWS Lambda Deployment

### Order Sync Lambda

The `syncRunner.ts` handler can be deployed as a Lambda function triggered by EventBridge (nightly cron).

### Summary Email Lambda

Deploy `sendSummary.ts` as a Lambda function triggered daily.

### API Lambda

Deploy the Express app using `@vendia/serverless-express` or AWS SAM.

### IAM Permissions

Lambda functions need:
- `ses:SendEmail` for email sending
- `s3:GetObject` if using S3 for COGS CSV
- VPC access if database is in a VPC

## Database Maintenance

### Refresh Materialized View

The `sku_sales_daily` materialized view should be refreshed periodically:

```sql
REFRESH MATERIALIZED VIEW CONCURRENTLY sku_sales_daily;
```

Set up a cron job or scheduled Lambda to run this daily.

## Security Best Practices

- ✅ All secrets in environment variables (never hard-coded)
- ✅ Parameterized SQL queries (no string concatenation)
- ✅ API token authentication
- ✅ CORS configuration
- ✅ Error logging without exposing secrets
- ✅ Unique IDs (UUIDs) for all records
- ✅ Foreign key constraints for data integrity

## Project Structure

```
green-industry-sales/
├── apps/
│   ├── backend/
│   │   ├── src/
│   │   │   ├── api/           # Express API routes
│   │   │   ├── config.ts       # Configuration loading
│   │   │   ├── db.ts           # Database layer
│   │   │   ├── email/          # Email service
│   │   │   ├── models.ts       # TypeScript interfaces
│   │   │   ├── reports/        # Reporting queries
│   │   │   ├── schema.sql       # Database schema
│   │   │   ├── sources/        # Store integrations
│   │   │   ├── sync/           # Order sync
│   │   │   └── utils/          # Utilities
│   │   └── package.json
│   └── web/
│       ├── app/                # Next.js App Router
│       ├── components/         # React components
│       └── lib/                # API client
├── scripts/
│   ├── setup-neon.sh          # Neon database setup
│   ├── setup-aws.sh           # AWS resources setup
│   └── README.md              # Setup instructions
└── README.md
```

## License

Private - All Rights Reserved

## Support

For issues or questions, contact the development team.
