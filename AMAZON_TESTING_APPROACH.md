# Amazon SP-API Testing Approach

## Strategy

Before making code changes, we should test with your actual credentials to determine:
1. The correct endpoint URL format
2. Required authentication headers
3. Whether AWS Signature V4 signing is needed
4. The correct region/endpoint mapping

## Test Script Created

I've created `apps/backend/test-amazon-endpoints.ts` which:
- Loads your Amazon credentials from the database
- Tests multiple endpoint formats
- Shows which format works
- Provides recommendations

## How to Run the Test

### Prerequisites

Make sure you have a `.env` file in `apps/backend/` with:
```bash
NEON_DATABASE_URL=your_database_url
CREDENTIALS_ENCRYPTION_KEY=your_encryption_key
```

### Run the Test

```bash
cd apps/backend
npm run test:amazon:endpoints
```

## What the Test Does

1. **Loads Credentials**: Gets your Amazon credentials from the database
2. **Gets LWA Token**: Authenticates with Login with Amazon
3. **Tests Endpoint Formats**:
   - `https://sellingpartnerapi-na.amazon.com` (geographic code)
   - `https://sellingpartnerapi-eu.amazon.com` (geographic code)
   - `https://sellingpartnerapi-fe.amazon.com` (geographic code)
   - `https://sellingpartnerapi-{aws-region}.amazon.com` (if region is AWS format)
   - `https://sellingpartnerapi.amazon.com` (no region)

4. **Shows Results**: Which endpoints work and which fail

## Expected Outcomes

### Scenario 1: LWA Token Only Works
If one of the endpoint formats works with just the LWA token:
- ✅ We know the correct endpoint format
- ✅ We can update the code with confidence
- ✅ No AWS signing needed

### Scenario 2: All Endpoints Fail with 401/403
If all endpoints fail with authentication errors:
- ⚠️ AWS Signature V4 signing is likely required
- ⚠️ We need AWS credentials (Access Key, Secret Key, Role ARN)
- ⚠️ Need to implement AWS signing using `@aws-sdk/signature-v4`

### Scenario 3: DNS Errors
If we get DNS resolution errors:
- ❌ Endpoint format is wrong
- ✅ Test will show which format resolves correctly

## Next Steps After Testing

1. **Review Test Results**: See which endpoint format works
2. **Update Code**: Make minimal changes based on test results
3. **Add AWS Signing** (if needed): Implement Signature V4 if required
4. **Test Full Sync**: Run the actual sync to verify orders are fetched

## Official Amazon SP-API Documentation

According to Amazon's official documentation:
- Base URLs use geographic codes: `na`, `eu`, `fe`
- Format: `https://sellingpartnerapi-{geo}.amazon.com`
- Most operations require AWS Signature V4 signing
- LWA token is required for authentication
- AWS credentials (Access Key, Secret Key, Role ARN) are typically needed

## Files

- `apps/backend/test-amazon-endpoints.ts` - Test script
- `apps/backend/src/sources/amazon.ts` - Current implementation (has my changes - we'll revert if test shows different approach)

## Reverting Changes

If the test shows a different approach is needed, we can revert my changes:

```bash
git checkout apps/backend/src/sources/amazon.ts
git checkout apps/backend/src/utils/loadCredentialsFromDB.ts
```

Then implement the correct approach based on test results.


