# Event Log Analysis & Fixes
**Date:** December 6, 2025
**Status:** Issues Identified & Partially Fixed

## 1. Issues Found

### 🔴 Critical Failures
1. **Amazon SP-API Authorization Error (403)**
   - **Error:** `The access token you provided is revoked, malformed or invalid.`
   - **Impact:** Amazon orders are not syncing.
   - **Cause:** Expired or revoked refresh token.
   - **Action Required:** Manually refresh Amazon credentials.

2. **Stripe API Error (400)**
   - **Error:** `Received unknown parameter: created`
   - **Impact:** Stripe transactions are not syncing.
   - **Cause:** The code was attempting to filter Payment Links by `created` date, which the Stripe API does not support for that endpoint.
   - **Status:** ✅ **FIXED** (Updated `apps/backend/src/sources/stripe.ts` to filter in memory).

### ⚠️ Warnings / Past Issues
3. **COGS Import Schema Error**
   - **Error:** `Query failed: column o.return_cost does not exist` (occurred on 2025-12-04)
   - **Status:** ✅ **RESOLVED**. Verified that `return_cost` column now exists in the database.

4. **Duplicate SKUs in CSV**
   - **Warning:** Duplicate SKUs found during import.
   - **Status:** Informational. Data import likely skipped duplicates or processed first occurrence.

## 2. Fixes Applied

### Stripe Sync Fix
- Modified `apps/backend/src/sources/stripe.ts` to remove the `created` parameter from the `fetchStripePaymentLinks` API call.
- Implemented in-memory filtering for date ranges to maintain functionality.

## 3. Next Steps

1. **Refresh Amazon Credentials:**
   - Run the Amazon credential refresh process or update tokens in the database.

2. **Monitor Next Sync:**
   - Check logs after the next nightly sync (or run a manual sync) to confirm Stripe is working.

3. **Check Manual Sync:**
   - A `manual_sync` initiated at 07:17 seems to be stuck or running long. Verify process status.

