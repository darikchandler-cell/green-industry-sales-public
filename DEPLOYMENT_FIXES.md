# Deployment Fixes Applied

## Issues Fixed

### 1. ✅ Metrics Endpoint Routing Issue
**Problem**: `GET /metrics` returned "Cannot GET /metrics" error

**Fix**: Added a root `/metrics` endpoint that returns available endpoints and usage information.

**File**: `apps/backend/src/api/routes/metrics.ts`
- Added `GET /metrics` route that lists available endpoints
- Returns helpful JSON response with endpoint documentation

**Testing**:
```bash
curl -H "Authorization: Bearer $API_TOKEN" \
  https://YOUR_API_ID.execute-api.us-west-2.amazonaws.com/prod/metrics
```

---

### 2. ✅ Orders Endpoint Returning Null
**Problem**: Orders endpoint returned `null` for `success` and `total` fields

**Fix**: Improved count query handling to ensure it always returns a valid count, even when there are no orders.

**File**: `apps/backend/src/api/routes/orders.ts`
- Fixed count query to properly handle edge cases
- Added null safety check for count result
- Ensures `total` is always a number (defaults to 0 if no results)

**Testing**:
```bash
curl -H "Authorization: Bearer $API_TOKEN" \
  https://YOUR_API_ID.execute-api.us-west-2.amazonaws.com/prod/orders
```

---

### 3. ✅ CloudWatch PutMetricData Permission
**Problem**: Lambda role missing `cloudwatch:PutMetricData` permission, preventing custom metrics from being sent

**Fix**: Added CloudWatch PutMetricData permission to IAM policy

**Files**:
- `scripts/setup-aws.sh` - Updated to include CloudWatch permission for new setups
- `scripts/update-iam-cloudwatch.sh` - New script to update existing IAM policy

**To Apply Fix**:

**Option 1: Update Existing Policy (Recommended)**
```bash
./scripts/update-iam-cloudwatch.sh
```

**Option 2: Re-run Setup (Only if you want to recreate resources)**
```bash
./scripts/setup-aws.sh
```

**Verification**:
```bash
# Check policy has CloudWatch permission
aws iam get-policy-version \
  --policy-arn "arn:aws:iam::$(aws sts get-caller-identity --query Account --output text):policy/green-industry-sales-lambda-policy" \
  --version-id $(aws iam get-policy --policy-arn "arn:aws:iam::$(aws sts get-caller-identity --query Account --output text):policy/green-industry-sales-lambda-policy" --query 'Policy.DefaultVersionId' --output text) \
  --query 'PolicyVersion.Document' | grep -i cloudwatch
```

---

## Deployment Steps

### 1. Update IAM Policy (if not already done)
```bash
./scripts/update-iam-cloudwatch.sh
```

### 2. Deploy Updated Lambda Functions
```bash
./scripts/deploy-lambdas.sh
```

This will:
- Build the backend with fixes
- Package Lambda functions
- Upload to S3
- Update Lambda function code and configuration

### 3. Test Fixes

**Test Metrics Endpoint**:
```bash
API_URL="https://2b0u2i74t4.execute-api.us-west-2.amazonaws.com/prod"
API_TOKEN="your-token-here"

# Test root metrics endpoint
curl -H "Authorization: Bearer $API_TOKEN" "$API_URL/metrics"

# Test metrics summary
curl -H "Authorization: Bearer $API_TOKEN" "$API_URL/metrics/summary?from=2024-01-01&to=2024-12-31"
```

**Test Orders Endpoint**:
```bash
# Test orders endpoint
curl -H "Authorization: Bearer $API_TOKEN" "$API_URL/orders"

# Should return:
# {
#   "success": true,
#   "data": {
#     "items": [...],
#     "total": 0,  # or actual count
#     "limit": 100,
#     "offset": 0
#   }
# }
```

**Test CloudWatch Metrics**:
```bash
# Invoke a Lambda function and check CloudWatch logs
aws lambda invoke \
  --function-name green-industry-sales-sync \
  --region us-west-2 \
  --payload '{}' \
  /tmp/response.json

# Check CloudWatch metrics (should see custom metrics)
aws cloudwatch get-metric-statistics \
  --namespace "GreenIndustrySales" \
  --metric-name "API.Requests" \
  --start-time $(date -u -d '1 hour ago' +%Y-%m-%dT%H:%M:%S) \
  --end-time $(date -u +%Y-%m-%dT%H:%M:%S) \
  --period 3600 \
  --statistics Sum \
  --region us-west-2
```

---

## Files Changed

1. `apps/backend/src/api/routes/metrics.ts`
   - Added root `/metrics` endpoint

2. `apps/backend/src/api/routes/orders.ts`
   - Fixed count query to handle null results properly

3. `scripts/setup-aws.sh`
   - Added CloudWatch PutMetricData permission to IAM policy

4. `scripts/update-iam-cloudwatch.sh` (NEW)
   - Script to update existing IAM policy with CloudWatch permission

---

## Verification Checklist

- [ ] IAM policy updated with CloudWatch permission
- [ ] Lambda functions redeployed
- [ ] `/metrics` endpoint returns endpoint list
- [ ] `/metrics/summary` endpoint works with date parameters
- [ ] `/orders` endpoint returns valid response with `success: true` and `total: number`
- [ ] CloudWatch custom metrics are being sent (check CloudWatch console)

---

## Rollback Instructions

If issues occur after deployment:

1. **Revert Lambda Code**:
   ```bash
   # Redeploy previous version from git
   git checkout HEAD~1 apps/backend/src/api/routes/
   ./scripts/deploy-lambdas.sh
   ```

2. **Revert IAM Policy** (if needed):
   ```bash
   # List policy versions
   aws iam list-policy-versions --policy-arn "arn:aws:iam::ACCOUNT_ID:policy/green-industry-sales-lambda-policy"
   
   # Set previous version as default
   aws iam set-default-policy-version \
     --policy-arn "arn:aws:iam::ACCOUNT_ID:policy/green-industry-sales-lambda-policy" \
     --version-id PREVIOUS_VERSION_ID
   ```

---

## Notes

- The metrics endpoint fix is backward compatible - existing `/metrics/summary` and `/metrics/sku/:sku` endpoints continue to work
- The orders endpoint fix ensures consistent response format even with empty results
- CloudWatch permission is non-breaking - functions will continue to work even if metrics fail (they just won't be sent)

