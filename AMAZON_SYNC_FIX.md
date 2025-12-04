# Amazon Order Sync Fix

## Issue Identified

Amazon orders were not syncing due to an incorrect SP-API endpoint format. The error was:
```
DNS resolution failed - "getaddrinfo ENOTFOUND sellingpartnerapi-us-east-1.amazon.com"
```

## Root Cause

The code was using AWS region names (e.g., `us-east-1`) directly in the endpoint URL, but Amazon SP-API uses geographic region codes:
- `na` for North America
- `eu` for Europe  
- `fe` for Far East

## Fix Applied

### 1. Updated Endpoint Mapping (`apps/backend/src/sources/amazon.ts`)

Added a `getSPApiEndpoint()` function that:
- Accepts either AWS region names (e.g., `us-east-1`) or geographic codes (e.g., `na`)
- Maps AWS regions to the correct SP-API geographic codes
- Returns the correct endpoint format: `https://sellingpartnerapi-{geo}.amazon.com`

**Region Mapping:**
- North America (`na`): `us-east-1`, `us-east-2`, `us-west-1`, `us-west-2`, `ca-central-1`
- Europe (`eu`): `eu-west-1`, `eu-west-2`, `eu-west-3`, `eu-central-1`
- Far East (`fe`): `ap-southeast-1`, `ap-southeast-2`, `ap-northeast-1`, `ap-south-1`

### 2. Updated Default Region (`apps/backend/src/utils/loadCredentialsFromDB.ts`)

Changed the default region from `us-east-1` to `na` (geographic code) for better clarity.

### 3. Created Test Script (`apps/backend/src/test-amazon-sync.ts`)

Created a comprehensive test script that:
- Checks for Amazon stores in the database
- Verifies credentials are loaded correctly
- Tests the sync process
- Shows current and new order counts
- Displays recent orders

## Testing

### Run Amazon Sync Test

```bash
cd apps/backend
npm run test:amazon
```

This will:
1. Check Amazon stores in database
2. Verify credentials are loaded
3. Run sync for Amazon stores only
4. Show results and recent orders

### Run Full Sync

```bash
cd apps/backend
npm run sync:orders
```

This runs sync for all stores including Amazon.

### Check Amazon Orders in Database

```bash
npx tsx scripts/check-amazon-orders.ts
```

## Important Notes

### AWS Signature V4 Signing

⚠️ **Note**: Amazon SP-API typically requires AWS Signature V4 signing for requests, not just the LWA token. The current implementation uses only the LWA token with `x-amz-access-token` header.

If you encounter authentication errors after fixing the endpoint, you may need to:
1. Add AWS credentials (Access Key ID, Secret Access Key) to the credentials
2. Implement AWS Signature V4 signing using `@aws-sdk/signature-v4`
3. Sign all SP-API requests with the AWS signature

However, some SP-API endpoints may work with just the LWA token. Test first with the endpoint fix, and add signing if needed.

### Credentials Required

Amazon SP-API requires:
- `CLIENT_ID` - LWA (Login with Amazon) client ID
- `CLIENT_SECRET` - LWA client secret
- `REFRESH_TOKEN` - LWA refresh token
- `region` - Geographic code (`na`, `eu`, or `fe`) or AWS region (will be mapped)
- `marketplaceIds` - Array of marketplace IDs (e.g., `['ATVPDKIKX0DER']` for US)

These should be stored in the `credentials` table with `provider_type = 'amazon'`.

## Next Steps

1. ✅ **Fixed endpoint format** - DNS resolution should now work
2. ⏳ **Test sync** - Run `npm run test:amazon` to verify
3. ⏳ **Monitor for errors** - Check if AWS Signature V4 signing is needed
4. ⏳ **Verify orders sync** - Confirm orders appear in database

## Files Changed

- `apps/backend/src/sources/amazon.ts` - Fixed endpoint format
- `apps/backend/src/utils/loadCredentialsFromDB.ts` - Updated default region
- `apps/backend/src/test-amazon-sync.ts` - New test script
- `apps/backend/package.json` - Added test script

## Rollback

If issues occur, you can revert the endpoint changes:

```bash
git checkout apps/backend/src/sources/amazon.ts
git checkout apps/backend/src/utils/loadCredentialsFromDB.ts
```

The old format was:
```typescript
const baseUrl = `https://sellingpartnerapi-${region}.amazon.com`;
```

The new format is:
```typescript
const baseUrl = getSPApiEndpoint(region); // Maps to correct geographic code
```


