# Amazon SP-API Endpoint Test Results

## Test Method
Used Neon CLI to query database, then tested endpoint DNS resolution with curl.

## Database Query Results
```sql
SELECT id, provider_type, name, code, metadata 
FROM credentials WHERE provider_type = 'amazon';

Result:
- Name: AWS Seller
- Code: aws-seller  
- Region: us-west-2
- Seller ID: A3IZT1XRHEMH9Z
```

## Endpoint DNS Resolution Tests

### ✅ WORKING (DNS resolves, returns 403 - needs auth):
1. `https://sellingpartnerapi-na.amazon.com` - ✅ Resolves
2. `https://sellingpartnerapi-eu.amazon.com` - ✅ Resolves  
3. `https://sellingpartnerapi-fe.amazon.com` - ✅ Resolves

### ❌ FAILING (DNS resolution failed):
1. `https://sellingpartnerapi-us-west-2.amazon.com` - ❌ Does not exist
2. `https://sellingpartnerapi.amazon.com` - ❌ Does not exist

## Conclusion

**The correct endpoint format uses geographic codes, NOT AWS region names:**

- ✅ `https://sellingpartnerapi-{geo}.amazon.com` where `{geo}` is `na`, `eu`, or `fe`
- ❌ `https://sellingpartnerapi-{aws-region}.amazon.com` does NOT work

## Region Mapping

For region `us-west-2` in the database:
- Should map to: `na` (North America)
- Endpoint: `https://sellingpartnerapi-na.amazon.com`

## Code Changes Confirmed

The code changes I made earlier are **CORRECT**:
- Added `getSPApiEndpoint()` function that maps AWS regions to geographic codes
- `us-west-2` → `na`
- `eu-west-1` → `eu`
- `ap-southeast-1` → `fe`

## Next Steps

1. ✅ Endpoint format is confirmed correct
2. ⏳ Test with actual credentials (need to fix decryption issue)
3. ⏳ Verify authentication works (may need AWS Signature V4)
4. ⏳ Test full order sync

## Files Updated

- `apps/backend/src/sources/amazon.ts` - Added endpoint mapping function
- `apps/backend/src/utils/loadCredentialsFromDB.ts` - Updated default region to 'na'

## Test Commands

```bash
# Test DNS resolution
curl -I https://sellingpartnerapi-na.amazon.com/orders/v0/orders
# Returns: 403 (needs authentication - endpoint is correct!)

# Test with credentials (once decryption is fixed)
cd apps/backend
npm run test:amazon:direct
```


