# Testing Guide

## Quick Test Checklist

### 1. ✅ Database Connection
```bash
# Test connection
psql "$(grep NEON_DATABASE_URL apps/backend/.env | cut -d= -f2)" -c "SELECT COUNT(*) FROM orders;"
```

### 2. ✅ Lambda Functions
```bash
# Test sync function
aws lambda invoke --function-name green-industry-sales-sync \
  --region us-west-2 --payload '{}' /tmp/response.json
cat /tmp/response.json | jq '.'

# Check logs
aws logs tail /aws/lambda/green-industry-sales-sync --region us-west-2 --since 10m

# Test summary function
aws lambda invoke --function-name green-industry-sales-summary \
  --region us-west-2 --payload '{}' /tmp/response.json
```

### 3. ✅ Environment Variables
```bash
# Verify Lambda has env vars
aws lambda get-function-configuration \
  --function-name green-industry-sales-sync \
  --region us-west-2 \
  --query 'Environment.Variables' \
  --output json
```

### 4. ✅ Local Sync Test (Small Batch)
```bash
cd apps/backend

# Test with recent orders only (modify checkpoint temporarily)
# Or test with 1 week of data
npm run sync:historical -- --platform woocommerce --store smart-sprinkler --years 0.02
# (0.02 years ≈ 1 week)
```

### 5. ✅ API Endpoint (if API Gateway is set up)
```bash
# Get API URL from setup
API_URL="https://YOUR_API_ID.execute-api.us-west-2.amazonaws.com/prod"
TOKEN="$(grep API_AUTH_TOKEN apps/backend/.env | cut -d= -f2)"

# Test health endpoint
curl "$API_URL/health"

# Test orders endpoint
curl -H "Authorization: Bearer $TOKEN" "$API_URL/orders?limit=10"
```

## Testing Recommendations

### Phase 1: Basic Functionality (Start Here)

1. **Test Database Schema**
   ```sql
   -- Verify all tables exist
   SELECT table_name FROM information_schema.tables 
   WHERE table_schema = 'public' 
   ORDER BY table_name;
   ```

2. **Test WooCommerce Connection**
   - Use the provided credentials
   - Fetch a small batch (last 7 days)
   - Verify orders appear in database

3. **Test SKU Normalization**
   ```sql
   -- Check normalized SKUs
   SELECT DISTINCT raw_sku, normalized_sku 
   FROM sku_aliases 
   LIMIT 10;
   ```

### Phase 2: Rate Limiting & Safety

1. **Test Historical Sync (Small)**
   ```bash
   # Test with 1 month of data
   npm run sync:historical -- --platform woocommerce --store smart-sprinkler --years 0.08
   ```
   
   **What to watch for:**
   - No 429 (rate limit) errors
   - Consistent request timing
   - Checkpoints updating correctly
   - No API bans

2. **Monitor Rate Limits**
   - Check logs for rate limit headers
   - Verify delays between requests
   - Confirm exponential backoff on errors

### Phase 3: Full Historical Sync

1. **Start with One Store**
   ```bash
   # Sync 3 years for WooCommerce
   npm run sync:historical -- --platform woocommerce --store smart-sprinkler --years 3
   ```

2. **Monitor Progress**
   - Watch logs for chunk progress
   - Check database for new orders
   - Verify no API bans

3. **Verify Data Quality**
   ```sql
   -- Check order counts
   SELECT 
     s.name,
     COUNT(DISTINCT o.id) as order_count,
     COUNT(oi.id) as item_count,
     MIN(o.placed_at) as earliest_order,
     MAX(o.placed_at) as latest_order
   FROM stores s
   LEFT JOIN orders o ON o.store_id = s.id
   LEFT JOIN order_items oi ON oi.order_id = o.id
   GROUP BY s.id, s.name;
   ```

### Phase 4: Production Readiness

1. **Test Nightly Sync**
   - Manually trigger Lambda function
   - Verify only new orders are fetched
   - Check checkpoint updates

2. **Test Email Reports**
   - Manually trigger summary Lambda
   - Verify email is sent
   - Check email content

3. **Test API Endpoints**
   - Query orders endpoint
   - Query metrics endpoint
   - Query SKU search endpoint
   - Verify authentication works

## Common Issues & Solutions

### Issue: Rate Limit Errors (429)

**Solution:**
- Reduce rate limits in `apps/backend/src/utils/rateLimiter.ts`
- Increase delays between chunks
- Check if you're on a lower API tier

### Issue: Connection Timeouts

**Solution:**
- Increase Lambda timeout (currently 900s for sync)
- Check network connectivity
- Verify API endpoints are accessible

### Issue: Missing Orders

**Solution:**
- Check checkpoint dates
- Verify date range in API calls
- Check for timezone issues
- Review API response logs

### Issue: SKU Normalization Issues

**Solution:**
- Check `sku_aliases` table for mappings
- Verify normalization function logic
- Review raw SKU formats from each platform

## Verification Queries

### Check Sync Status
```sql
-- Last sync per store
SELECT 
  s.name,
  s.code,
  sc.last_synced_at,
  sc.last_synced_order_date
FROM stores s
LEFT JOIN sync_checkpoint sc ON sc.store_id = s.id
ORDER BY sc.last_synced_at DESC;
```

### Check Order Distribution
```sql
-- Orders by platform
SELECT 
  s.platform,
  COUNT(DISTINCT o.id) as orders,
  COUNT(oi.id) as items,
  SUM(oi.line_total) as revenue
FROM stores s
JOIN orders o ON o.store_id = s.id
JOIN order_items oi ON oi.order_id = o.id
GROUP BY s.platform;
```

### Check Data Completeness
```sql
-- Orders with missing data
SELECT 
  COUNT(*) FILTER (WHERE customer_name IS NULL) as missing_customer_name,
  COUNT(*) FILTER (WHERE customer_email IS NULL) as missing_customer_email,
  COUNT(*) FILTER (WHERE shipping_country IS NULL) as missing_shipping_country
FROM orders;
```

## Performance Benchmarks

Expected sync times (approximate):

- **WooCommerce**: ~30 seconds per 30-day chunk
- **Shopify**: ~30 seconds per 30-day chunk
- **Amazon**: ~60 seconds per 7-day chunk
- **Walmart**: ~45 seconds per 14-day chunk

For 3 years:
- WooCommerce: ~18 minutes
- Shopify: ~18 minutes
- Amazon: ~2.6 hours
- Walmart: ~59 minutes

*Times vary based on order volume*

## Next Steps After Testing

1. ✅ All tests pass
2. ✅ Historical sync completes successfully
3. ✅ Data quality verified
4. ✅ Rate limits respected (no bans)
5. ✅ Ready for production use

Then:
- Set up regular nightly syncs (already configured)
- Set up email reports (already configured)
- Deploy API Gateway (if needed)
- Build frontend dashboard

