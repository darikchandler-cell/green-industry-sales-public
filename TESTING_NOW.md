# Testing Guide - Run Now

## Quick Test Commands

### 1. Build & Compile
```bash
cd apps/backend
npm run build
```

### 2. Run Comprehensive Test Suite
```bash
./scripts/test-all.sh
```

### 3. Test Database Connection
```bash
psql $NEON_DATABASE_URL -c "SELECT COUNT(*) FROM customers;"
psql $NEON_DATABASE_URL -c "SELECT COUNT(*) FROM custom_orders;"
psql $NEON_DATABASE_URL -c "SELECT COUNT(*) FROM orders;"
```

### 4. Test Local API Server
```bash
cd apps/backend
npm run dev
# In another terminal:
curl http://localhost:3001/health
```

### 5. Test Order Sync (Small Test)
```bash
cd apps/backend
npm run sync:orders
```

### 6. Test Stripe Sync (if configured)
```bash
cd apps/backend
npm run sync:stripe -- --recent
```

### 7. Test Customer Search (after API is running)
```bash
# Get API token from .env
API_TOKEN=$(grep API_AUTH_TOKEN apps/backend/.env | cut -d= -f2)

# Test customer search
curl -H "Authorization: Bearer $API_TOKEN" \
  "http://localhost:3001/customers/search?email=test@example.com"
```

## Database Migration (If Not Done)

If you haven't run the schema migration yet:

```bash
psql $NEON_DATABASE_URL -f apps/backend/src/schema.sql
```

## Expected Test Results

✅ **TypeScript Compilation**: Should compile without errors
✅ **Database Connection**: Should connect successfully
✅ **Schema Check**: All tables should exist
✅ **API Server**: Should start and respond to health check
✅ **Customer Functions**: Should load without errors
✅ **Stripe Integration**: Should load (if API key configured)
✅ **WooCommerce Integration**: Should load (if configured)

## Troubleshooting

### If TypeScript compilation fails:
- Check for missing imports
- Verify all types are defined
- Run `npm install` to ensure dependencies are installed

### If database connection fails:
- Verify `NEON_DATABASE_URL` is set in `.env`
- Check database is accessible
- Verify schema has been applied

### If API server fails:
- Check port 3001 is available
- Verify all environment variables are set
- Check for missing dependencies

## Next Steps After Testing

1. ✅ All tests pass → Ready for production
2. ⚠️ Some tests fail → Review errors and fix
3. 🔄 Run historical sync → `npm run sync:historical -- --platform woocommerce --store smart-sprinkler --years 0.02` (test with 1 week first)

