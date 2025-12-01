# Sync Verification - All Stores

## ✅ Credentials Status

All 11 credentials are properly configured and can be decrypted:

- **7 WooCommerce Stores**: All have consumerKey, consumerSecret, and baseUrl
- **1 Shopify Store**: Has accessToken and shop domain
- **1 Walmart Account**: Has clientId and clientSecret
- **1 Amazon (AWS Seller)**: Has clientId, clientSecret, refreshToken, and sellerId
- **1 Shippo Account**: Has apiKey

## 🔄 Sync Process Updates

### What Changed

1. **Database-Driven Credentials**: 
   - Sync now loads credentials from the `credentials` table instead of environment variables
   - All credentials are decrypted using the `CREDENTIALS_ENCRYPTION_KEY`
   - Falls back to config credentials if database load fails

2. **Store Loading**:
   - `loadCredentialsFromDB()` function loads all active credentials
   - Converts encrypted credentials to store config format
   - Handles all provider types: WooCommerce, Shopify, Walmart, Amazon

3. **Amazon Credentials**:
   - Credentials are set in `process.env` with proper prefix format
   - Prefix: `AMAZON_{CODE}_CLIENT_ID`, `AMAZON_{CODE}_CLIENT_SECRET`, etc.
   - Hyphens in codes are replaced with underscores in env variable names

## 🧪 Testing Sync

### Test Credentials Loading
```bash
cd apps/backend
npx tsx src/test-credentials-load.ts
```

### Test Full Sync
```bash
cd apps/backend
npx tsx src/test-sync-all-stores.ts
```

### Run Production Sync
```bash
cd apps/backend
npm run sync:orders
```

## 📊 Expected Results

When sync runs, it should:
1. Load all 11 active credentials from database
2. Attempt to sync orders from:
   - 7 WooCommerce stores
   - 1 Shopify store
   - 1 Walmart account
   - 1 Amazon account
3. Process orders and store them in the database
4. Update sync checkpoints for each store

## 🔍 Verification Steps

1. **Check Credentials in Database**:
   ```sql
   SELECT provider_type, code, name, is_active 
   FROM credentials 
   WHERE is_active = true 
   ORDER BY provider_type, code;
   ```

2. **Check Orders After Sync**:
   ```sql
   SELECT s.platform, s.code, COUNT(o.id) as order_count, MAX(o.placed_at) as last_order
   FROM stores s
   LEFT JOIN orders o ON s.id = o.store_id
   GROUP BY s.id, s.platform, s.code
   ORDER BY s.platform, s.code;
   ```

3. **Check Sync Logs**:
   ```sql
   SELECT id, type, status, orders_processed, items_processed, started_at, completed_at
   FROM sync_logs
   ORDER BY started_at DESC
   LIMIT 10;
   ```

## ⚠️ Common Issues

1. **Amazon Credentials**: Make sure env prefix matches (hyphens → underscores)
2. **Shopify Shop Domain**: Should be in format `shopname.myshopify.com` or just `shopname`
3. **WooCommerce Base URL**: Should include protocol (https://) and no trailing slash
4. **Connection Errors**: Check connection status dots in credentials GUI

## 🚀 Next Steps

1. Run test sync to verify all stores connect
2. Check for any connection errors
3. Verify orders are being synced from all stores
4. Monitor sync logs for any issues

