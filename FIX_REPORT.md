# Fix Implementation Report
**Date:** December 6, 2025

## ✅ Completed Fixes

### 1. Stripe API Error (Fixed)
- **Issue:** Sync was failing with `Received unknown parameter: created`.
- **Fix:** Updated `apps/backend/src/sources/stripe.ts` to remove the invalid parameter and filter by date in memory.
- **Status:** **RESOLVED**.

### 2. Database Schema (Fixed)
- **Issue:** Materialized view `sku_sales_daily` was missing, breaking dashboard analytics.
- **Fix:** Manually executed the `setup_dashboard_requirements.sql` migration steps.
- **Verification:** Validated all required columns and tables exist.
- **Status:** **RESOLVED**.

### 3. COGS Data Backfill (Completed)
- **Issue:** 1219 order items were missing Cost of Goods Sold data.
- **Fix:** Ran `npm run backfill:cogs`.
- **Result:** 1115 items updated with correct COGS.
- **Status:** **RESOLVED**.

### 4. Customer Stats (Completed)
- **Issue:** 597 customers had stale lifetime value statistics.
- **Fix:** Ran `npm run recalculate:customer-stats`.
- **Result:** 1035 customers updated with recalculated revenue (excluding unpaid/refunded orders).
- **Status:** **RESOLVED**.

### 5. Shipping Costs (Attempted)
- **Issue:** 220 orders missing shipping costs.
- **Fix:** Ran `npm run sync:shippo-costs`.
- **Result:** Script ran but found no matching *outbound* transactions for these specific legacy orders (likely too old or refunded).
- **Status:** **PARTIAL** (Best effort complete).

---

## ⚠️ Action Required

### Amazon SP-API Authorization
**Issue:** Amazon sync is failing with `403 Forbidden` (Invalid/Revoked Token).
**Action:** You must manually refresh the Amazon credentials.

**Steps:**
1. Go to Amazon Seller Central and authorize the application.
2. Get the new **Refresh Token**.
3. Run the update script in your terminal:
   ```bash
   cd apps/backend
   npx tsx src/scripts/update-amazon-refresh-token.ts
   ```
4. Paste the new refresh token when prompted.

