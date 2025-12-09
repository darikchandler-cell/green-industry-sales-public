# Sync Audit Report

**Date:** December 9, 2025  
**Status:** ⚠️ Partially Working - 1 Critical Issue

---

## Executive Summary

| Platform | Status | Orders Synced | Notes |
|----------|--------|---------------|-------|
| WooCommerce | ✅ Working | 0 (caught up) | All 6 stores syncing correctly |
| Shopify | ✅ Working | 1 | Synced successfully |
| Walmart | ✅ Working | 2 | Synced successfully |
| Stripe | ✅ Working | 0 (caught up) | No new orders in date range |
| Amazon | ❌ FAILING | 0 | **Access token revoked/invalid** |

**Overall:** 8 of 9 stores are syncing correctly. Amazon requires immediate credential fix.

---

## Detailed Findings

### ✅ Working Stores

#### WooCommerce (6 stores)
All WooCommerce stores are syncing correctly:
- `big-irrigation` - No new orders since checkpoint
- `big-irrigation-canada` - No new orders since checkpoint
- `fx-luminaire-lighting` - No new orders since checkpoint
- `lvl-low-voltage-lighting` - No new orders since checkpoint
- `plf-pro-lawn-fertilizer` - No new orders since checkpoint
- `smart-sprinkler` - No new orders since checkpoint

> Note: "0 orders fetched" means the stores are already caught up - there haven't been new orders since the last sync.

#### Shopify (1 store)
- `lighting-disty` - ✅ Synced 1 order and 1 item

#### Walmart (1 store)
- `walmart` - ✅ Synced 2 orders and 2 items

#### Stripe (1 store)
- `bis-stripe` - ✅ Working, 0 new payment links/invoices in 7-day window

---

### ❌ Critical Issues

#### 1. Amazon SP-API Authentication Failure
**Store:** `aws-seller`  
**Error:** 403 Forbidden - Unauthorized

```
Error: Access to requested resource is denied.
Details: The access token you provided is revoked, malformed or invalid.
```

**Root Cause:** The Amazon refresh token has likely expired or been revoked.

**Action Required:**
1. Log into Amazon Seller Central
2. Go to Apps & Services > Manage Your Apps
3. Re-authorize the application to get a new refresh token
4. Update the refresh token in the credentials table

---

### ⚠️ Non-Critical Issues

#### 2. Orphaned "Running" Sync Logs
Multiple sync log entries are stuck in "running" status from days ago:
- 12/7/2025, 9:36:27 PM
- 12/7/2025, 8:48:41 PM
- 12/7/2025, 5:01:03 PM
- 12/5/2025, 11:17:00 PM

**Root Cause:** The web frontend's "Sync Now" button creates a log entry but doesn't actually run the sync.

**Recommendation:** 
- Clean up orphaned logs (mark as 'failed' or 'cancelled')
- Fix the sync trigger to either run the sync or remove the misleading button

#### 3. Google Ads Sync Bug
```
TypeError: credentials.filter is not a function
```
The Google Ads sync has a code bug where `credentials` is not an array when expected.

**Impact:** Low - Google Ads cost tracking won't work until fixed.

#### 4. Stale Checkpoint Appearance
Some stores show old checkpoint dates (100+ hours ago), but this is **expected behavior**:
- Checkpoints only update when **new orders are found**
- If a store hasn't had orders recently, the checkpoint stays old
- This does NOT indicate sync failure

---

## Database Statistics

| Metric | Value |
|--------|-------|
| Total Orders | 3,858 |
| Total Revenue | $1,334,244.21 |
| Active Stores | 10 |
| Inactive/Test Stores | 4 |

### Orders by Store
| Store | Orders | Revenue | Latest Order |
|-------|--------|---------|--------------|
| Big Irrigation | 3,244 | $1,137,961.65 | Dec 8, 2025 |
| Lighting Disty | 429 | $112,664.82 | Nov 24, 2025 |
| Big Irrigation Canada | 95 | $47,337.00 | Dec 7, 2025 |
| Smart Sprinkler Supply | 28 | $18,891.98 | Dec 3, 2025 |
| FX Luminaire Lighting | 26 | $10,078.20 | Nov 26, 2025 |
| Walmart | 25 | $4,939.05 | Dec 4, 2025 |
| LVL - Low Voltage Lighting | 8 | $2,139.86 | Dec 3, 2025 |
| PLF - Pro Lawn Fertilizer | 3 | $231.65 | Jan 14, 2025 |
| AWS Seller (Amazon) | 0 | $0.00 | Never synced |

---

## Recommendations

### Immediate Actions

1. **🔴 Fix Amazon Credentials (CRITICAL)**
   - Generate new Amazon SP-API refresh token
   - Update credentials in database via GUI or API
   - Test with: `cd apps/backend && npm run test:amazon`

2. **🟡 Clean Up Orphaned Sync Logs**
   ```sql
   UPDATE sync_log 
   SET status = 'cancelled', 
       finished_at = NOW(), 
       details = '{"note": "Cleaned up orphaned running entry"}'
   WHERE status = 'running' 
     AND started_at < NOW() - INTERVAL '1 hour';
   ```

### Medium Priority

3. **Fix Sync Trigger Endpoint**
   The `/api/sync/trigger` endpoint creates a log but doesn't run the sync. Options:
   - A) Make it actually trigger the sync (add background job)
   - B) Remove the button and document manual sync process
   - C) Set up scheduled sync via cron/Lambda

4. **Fix Google Ads Sync Bug**
   Update `apps/backend/src/sync/syncGoogleAds.ts` to handle non-array credentials.

5. **Set Up Automated Sync Schedule**
   Currently sync only runs manually. Consider:
   - Cron job: `0 2 * * * cd /path/to/backend && npm run sync:orders`
   - AWS Lambda with CloudWatch Events
   - GitHub Actions scheduled workflow

### Low Priority

6. **Clean Up Test/Duplicate Stores**
   Inactive stores in database:
   - test-shopify
   - test-walmart
   - test-woocommerce
   - smart-sprinkler-supply (duplicate)
   - ssg-smart-sprinkler-supply (duplicate)

---

## How to Run Sync Manually

```bash
# Full order sync
cd apps/backend && npm run sync:orders

# Test specific platforms
npm run test:amazon        # Test Amazon credentials
npm run test:amazon-walmart # Test Amazon + Walmart

# Historical sync (backfill old orders)
npm run sync:historical

# Shippo shipping costs
npm run sync:shippo

# Stripe custom orders
npm run sync:stripe
```

---

## Conclusion

**The sync system is working correctly for 8 of 9 stores.**

The only critical issue is the Amazon credential failure, which requires manual intervention to generate a new refresh token from Amazon Seller Central.

All WooCommerce, Shopify, Walmart, and Stripe integrations are functioning properly and syncing orders as expected.

