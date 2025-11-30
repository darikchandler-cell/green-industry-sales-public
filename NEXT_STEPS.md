# Next Steps - Green Industry Sales Platform

## Immediate Actions (Do These First)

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

### 2. Test Order Sync Locally
```bash
cd apps/backend
npm run sync:orders
```

This will:
- Connect to Neon database
- Fetch orders from Smart Sprinkler Supply (WooCommerce)
- Normalize SKUs
- Store orders and items in database

**Expected**: Should see logs showing orders being processed.

### 3. Verify AWS SES Email
1. Go to [AWS SES Console](https://console.aws.amazon.com/ses/) (us-west-2)
2. Click "Verified identities" → "Create identity"
3. Choose "Email address"
4. Enter: `reports@hollowventures.com`
5. Check email and click verification link

**Why**: Without verification, emails won't send.

### 4. Test API Locally
```bash
cd apps/backend
npm run dev
```

In another terminal:
```bash
# Get API token from .env
API_TOKEN=$(grep API_AUTH_TOKEN apps/backend/.env | cut -d= -f2)

# Test health endpoint
curl http://localhost:3001/health

# Test orders endpoint
curl -H "Authorization: Bearer $API_TOKEN" \
  "http://localhost:3001/orders?from=2024-01-01&to=2024-12-31&limit=10"
```

## Deployment Steps

### 5. Package Lambda Functions

Create deployment packages for:
- `syncRunner.ts` (order sync)
- `sendSummary.ts` (daily summary email)
- API handler (Express app)

### 6. Deploy to AWS Lambda

1. Upload packages to S3 bucket: `green-industry-sales-lambda-deploy-1764543246`
2. Create Lambda functions:
   - `green-industry-sales-sync` (order sync)
   - `green-industry-sales-summary` (daily summary)
   - `green-industry-sales-api` (API handler)
3. Configure environment variables in Lambda
4. Set IAM role: `green-industry-sales-lambda-role`

### 7. Connect EventBridge to Lambda

Add Lambda targets to EventBridge rules:
- `green-industry-sales-nightly-sync` → `green-industry-sales-sync`
- `green-industry-sales-daily-summary` → `green-industry-sales-summary`

### 8. Set Up API Gateway

Create API Gateway endpoint pointing to `green-industry-sales-api` Lambda.

## Frontend Setup

### 9. Configure Frontend
```bash
cd apps/web
# Create .env.local
echo "NEXT_PUBLIC_API_BASE_URL=https://your-api-gateway-url.com" > .env.local
npm run dev
```

### 10. Build and Deploy Frontend

Deploy to Vercel, Netlify, or your preferred hosting.

## Testing Checklist

- [ ] Order sync runs successfully
- [ ] Orders appear in database
- [ ] API endpoints return data
- [ ] SKU normalization works
- [ ] Email verification complete
- [ ] Lambda functions deployed
- [ ] EventBridge triggers working
- [ ] Frontend connects to API

## Current Status

✅ Database: Created and schema deployed
✅ AWS Resources: S3, IAM, EventBridge rules created
✅ Environment: Configured with credentials
✅ Email Config: Set to reports@hollowventures.com
⏳ Dependencies: Need to install
⏳ Testing: Need to test sync
⏳ Deployment: Lambda functions need deployment
⏳ SES: Email needs verification

## Quick Start Commands

```bash
# Full local setup
npm install
cd apps/backend && npm install
cd ../web && npm install

# Test sync
cd ../backend
npm run sync:orders

# Start API
npm run dev

# Start frontend (in another terminal)
cd ../web
npm run dev
```
