# Pre-Production Checklist

## ⚠️ Current Status: NOT PRODUCTION READY

**Missing Critical Items:**
- ❌ No automated tests
- ❌ No integration tests
- ❌ No database migration testing
- ❌ No end-to-end testing
- ❌ No load/stress testing

## Required Testing Before Production

### 1. Database & Schema Testing ✅/❌

**Status**: Schema defined, but migration not tested

**Required Actions:**
```bash
# 1. Test database connection
psql $NEON_DATABASE_URL -c "SELECT version();"

# 2. Run migration
psql $NEON_DATABASE_URL -f apps/backend/src/migrations/add_shipping_and_tax.sql

# 3. Verify schema
psql $NEON_DATABASE_URL -c "\d orders"  # Should show shipping_cost_actual, shipping_profit
psql $NEON_DATABASE_URL -c "\d stores"
psql $NEON_DATABASE_URL -c "\d order_items"
```

**Expected**: All tables exist with correct columns

---

### 2. Integration Testing ✅/❌

**Status**: Code written, but not tested with real APIs

**Required Actions:**

#### A. WooCommerce Integration Test
```bash
cd apps/backend
npm run sync:orders
```

**Verify:**
- ✅ Orders fetched from Smart Sprinkler Supply
- ✅ Orders stored in database
- ✅ SKUs normalized correctly
- ✅ Order items linked properly
- ✅ Checkpoint updated

#### B. Historical Sync Test (Small Batch)
```bash
# Test with 1 week first
npm run sync:historical -- --platform woocommerce --store smart-sprinkler --years 0.02
```

**Verify:**
- ✅ No rate limit errors (429)
- ✅ Chunks processed correctly
- ✅ Checkpoints saved
- ✅ No API bans

#### C. Shippo Integration Test (if configured)
```bash
npm run sync:shippo -- --recent
```

**Verify:**
- ✅ Shipping costs fetched
- ✅ Shipping profit calculated
- ✅ Orders updated correctly

---

### 3. Lambda Function Testing ✅/❌

**Status**: Functions deployed, but not tested

**Required Actions:**

#### A. Test Sync Lambda
```bash
aws lambda invoke \
  --function-name green-industry-sales-sync \
  --region us-west-2 \
  --payload '{}' \
  /tmp/sync-response.json

cat /tmp/sync-response.json | jq '.'
```

**Verify:**
- ✅ Lambda executes successfully
- ✅ Returns success status
- ✅ Check CloudWatch logs for errors
- ✅ Orders synced to database

#### B. Test Summary Lambda
```bash
aws lambda invoke \
  --function-name green-industry-sales-summary \
  --region us-west-2 \
  --payload '{}' \
  /tmp/summary-response.json

cat /tmp/summary-response.json | jq '.'
```

**Verify:**
- ✅ Lambda executes successfully
- ✅ Email sent (check inbox)
- ✅ Email content correct
- ✅ Margin calculations accurate
- ✅ Tax report included

#### C. Test API Lambda
```bash
# If API Gateway is set up
curl -H "Authorization: Bearer $API_TOKEN" \
  https://YOUR_API_ID.execute-api.us-west-2.amazonaws.com/prod/health
```

**Verify:**
- ✅ API responds
- ✅ Authentication works
- ✅ Endpoints return data

---

### 4. Email Testing ✅/❌

**Status**: Email code written, but not tested

**Required Actions:**

#### A. Verify SES Email Address
```bash
# Check SES console
aws ses get-identity-verification-attributes \
  --identities reports@hollowventures.com \
  --region us-west-2
```

**Verify:**
- ✅ `reports@hollowventures.com` is verified
- ✅ Email can be sent

#### B. Test Email Sending
```bash
cd apps/backend
npm run send:summary
```

**Verify:**
- ✅ Email received at `darikchandler@gmail.com`
- ✅ Email format correct (HTML renders)
- ✅ All metrics present
- ✅ Margin calculations shown
- ✅ Tax report included

---

### 5. Data Quality Testing ✅/❌

**Status**: Not tested

**Required Actions:**

#### A. Verify Order Data
```sql
-- Check order completeness
SELECT 
  COUNT(*) as total_orders,
  COUNT(CASE WHEN customer_name IS NOT NULL THEN 1 END) as with_customer_name,
  COUNT(CASE WHEN customer_email IS NOT NULL THEN 1 END) as with_email,
  COUNT(CASE WHEN shipping_country IS NOT NULL THEN 1 END) as with_country,
  COUNT(CASE WHEN total_shipping > 0 THEN 1 END) as with_shipping
FROM orders;
```

**Expected**: High percentage of complete data

#### B. Verify SKU Normalization
```sql
-- Check SKU normalization
SELECT 
  COUNT(DISTINCT raw_sku) as raw_skus,
  COUNT(DISTINCT normalized_sku) as normalized_skus,
  COUNT(*) as total_aliases
FROM sku_aliases;
```

**Expected**: Normalized SKUs < Raw SKUs (consolidation working)

#### C. Verify Margin Calculations
```sql
-- Check margin data
SELECT 
  COUNT(*) as orders,
  COUNT(shipping_cost_actual) as with_shippo_data,
  SUM(shipping_profit) as total_shipping_profit,
  AVG(shipping_profit) as avg_shipping_profit
FROM orders
WHERE total_shipping > 0;
```

**Expected**: Shipping profit calculated correctly

---

### 6. Error Handling Testing ✅/❌

**Status**: Not tested

**Required Actions:**

#### A. Test Invalid API Credentials
- Temporarily break WooCommerce credentials
- Run sync
- **Verify**: Error logged, sync continues for other stores

#### B. Test Database Connection Failure
- Temporarily break database URL
- Run sync
- **Verify**: Error logged, graceful failure

#### C. Test Rate Limiting
- Run historical sync with aggressive dates
- **Verify**: Rate limits respected, no bans

---

### 7. Performance Testing ✅/❌

**Status**: Not tested

**Required Actions:**

#### A. Test Historical Sync Performance
```bash
# Time a 1-month sync
time npm run sync:historical -- --platform woocommerce --store smart-sprinkler --years 0.08
```

**Expected**: Completes in reasonable time (< 5 minutes for 1 month)

#### B. Test Lambda Timeout
- Sync large batch
- **Verify**: Completes within 15-minute Lambda timeout

#### C. Test Database Query Performance
```sql
-- Test report generation speed
EXPLAIN ANALYZE
SELECT ... -- (use actual report query)
```

**Expected**: Queries complete in < 5 seconds

---

### 8. Security Testing ✅/❌

**Status**: Partially implemented

**Required Actions:**

#### A. Verify No Hard-Coded Secrets
```bash
# Search for potential secrets
grep -r "password\|secret\|key" apps/backend/src --exclude-dir=node_modules | grep -v "process.env"
```

**Expected**: No hard-coded secrets found

#### B. Test API Authentication
```bash
# Test without token
curl https://YOUR_API/orders

# Test with invalid token
curl -H "Authorization: Bearer invalid" https://YOUR_API/orders
```

**Expected**: Both return 401 Unauthorized

#### C. Test SQL Injection Protection
- All queries use parameterized statements ✅ (already implemented)

---

### 9. Monitoring & Logging ✅/❌

**Status**: Logging implemented, monitoring not set up

**Required Actions:**

#### A. Verify CloudWatch Logs
```bash
aws logs tail /aws/lambda/green-industry-sales-sync --region us-west-2 --since 1h
```

**Verify:**
- ✅ Logs are being written
- ✅ Logs are readable
- ✅ Errors are logged with context

#### B. Set Up Alarms (Recommended)
- CloudWatch alarm for Lambda errors
- CloudWatch alarm for sync failures
- SNS notification for critical errors

---

### 10. Backup & Recovery Testing ✅/❌

**Status**: Not tested

**Required Actions:**

#### A. Test Database Backup
```bash
# Neon has automatic backups, but verify restore process
```

#### B. Test Data Recovery
- Simulate data loss scenario
- **Verify**: Can restore from backup

---

## Critical Path to Production

### Phase 1: Basic Functionality (MUST DO)
1. ✅ Run database migration
2. ✅ Test WooCommerce sync (small batch)
3. ✅ Test email sending
4. ✅ Verify Lambda functions execute
5. ✅ Test API endpoints (if deployed)

### Phase 2: Historical Sync (MUST DO)
1. ✅ Test 1-week historical sync
2. ✅ Verify no rate limit issues
3. ✅ Test 1-month historical sync
4. ✅ Verify data quality
5. ✅ Run full 3-year sync for Smart Sprinkler

### Phase 3: Production Readiness (SHOULD DO)
1. ⚠️ Set up CloudWatch alarms
2. ⚠️ Test error scenarios
3. ⚠️ Verify monitoring
4. ⚠️ Document runbooks
5. ⚠️ Set up backup verification

---

## Recommended Before Production

### High Priority
- [ ] Run all Phase 1 tests
- [ ] Run all Phase 2 tests
- [ ] Verify email delivery
- [ ] Test Lambda functions manually
- [ ] Verify data quality after sync

### Medium Priority
- [ ] Set up CloudWatch alarms
- [ ] Test error handling
- [ ] Performance testing
- [ ] Security audit

### Low Priority (Can Do Post-Launch)
- [ ] Automated test suite
- [ ] Load testing
- [ ] Disaster recovery testing

---

## Estimated Time to Production Ready

**Minimum (Critical Path Only)**: 2-4 hours
- Database migration: 15 min
- Basic sync test: 30 min
- Historical sync test: 1-2 hours
- Email/Lambda testing: 30 min
- Data verification: 30 min

**Recommended (Full Testing)**: 1-2 days
- All above plus:
- Error scenario testing: 2-4 hours
- Performance testing: 2-4 hours
- Monitoring setup: 2-4 hours
- Documentation: 2-4 hours

---

## Next Steps

1. **Start with Phase 1** (Basic Functionality)
2. **Run Phase 2** (Historical Sync)
3. **Evaluate results** - Are you comfortable with the data quality?
4. **Decide on Phase 3** - Do you need full monitoring before launch?

**Recommendation**: At minimum, complete Phase 1 and Phase 2 before syncing 3 years of historical data. Then you can go live with confidence.

