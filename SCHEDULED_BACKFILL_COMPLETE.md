# Scheduled Backfill Setup Complete ✅

## What Was Created

### 1. Lambda Handler
- **File**: `apps/backend/src/sync/historicalSyncAllResilientLambda.ts`
- **Purpose**: AWS Lambda handler for scheduled resilient backfill
- **Features**:
  - Skips already-completed stores
  - Retries failed stores automatically
  - Logs all activity to database
  - Returns detailed results

### 2. EventBridge Schedule
- **Rule Name**: `green-industry-sales-weekly-backfill`
- **Schedule**: Every Sunday at 3 AM UTC (Saturday 7 PM PST)
- **Frequency**: Weekly
- **Created in**: `scripts/setup-aws.sh`

### 3. Setup Script
- **File**: `scripts/setup-backfill-scheduler.sh`
- **Purpose**: Standalone script to create EventBridge rule

## Schedule Details

- **When**: Every Sunday at 3 AM UTC (Saturday 7 PM PST)
- **What**: Syncs last month (0.08 years) of orders
- **Behavior**: Automatically skips stores synced in last 24 hours
- **Retries**: Up to 2 retries per failed store

## Next Steps to Deploy

### 1. Deploy Lambda Function

You need to deploy the Lambda function. The handler is:
- **File**: `apps/backend/src/sync/historicalSyncAllResilientLambda.ts`
- **Handler**: `handler`
- **Runtime**: Node.js (latest)

### 2. Add Lambda as EventBridge Target

```bash
# Get your AWS account ID
ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)

# Add Lambda as target
aws events put-targets \
  --rule green-industry-sales-weekly-backfill \
  --targets "Id=1,Arn=arn:aws:lambda:us-west-2:${ACCOUNT_ID}:function:green-industry-sales-historical-backfill" \
  --region us-west-2
```

### 3. Grant EventBridge Permission

```bash
aws lambda add-permission \
  --function-name green-industry-sales-historical-backfill \
  --statement-id allow-eventbridge \
  --action 'lambda:InvokeFunction' \
  --principal events.amazonaws.com \
  --source-arn "arn:aws:events:us-west-2:${ACCOUNT_ID}:rule/green-industry-sales-weekly-backfill" \
  --region us-west-2
```

## How It Works

1. **EventBridge triggers** Lambda every Sunday at 3 AM UTC
2. **Lambda runs** resilient backfill script
3. **Script checks** each store's checkpoint
4. **Skips stores** synced in last 24 hours
5. **Syncs stores** that need backfill
6. **Retries** failed stores automatically
7. **Logs results** to `sync_log` table with `run_type = 'historical_sync_resilient'`

## Monitoring

### Check Sync Logs

```bash
cd apps/backend
npx tsx -e "
import { config } from 'dotenv';
config({ path: '.env' });
import { initDatabase, query } from './src/db.js';
import { loadConfig } from './src/config.js';

(async () => {
  const cfg = loadConfig();
  initDatabase(cfg.databaseUrl);
  
  const logs = await query(\`
    SELECT id, run_type, started_at, finished_at, status, details
    FROM sync_log
    WHERE run_type = 'historical_sync_resilient'
    ORDER BY started_at DESC
    LIMIT 10
  \`);
  
  console.log('Recent Scheduled Backfill Runs:');
  logs.forEach(log => {
    console.log(\`  \${log.status === 'success' ? '✅' : '❌'} \${log.started_at} - \${log.status}\`);
    if (log.details) {
      const d = typeof log.details === 'string' ? JSON.parse(log.details) : log.details;
      if (d.totalOrders) console.log(\`    Orders: \${d.totalOrders}, Stores: \${d.storesProcessed} (\${d.storesSkipped || 0} skipped)\`);
    }
  });
  
  process.exit(0);
})();
"
```

### Check CloudWatch Logs

```bash
aws logs tail /aws/lambda/green-industry-sales-historical-backfill --follow --region us-west-2
```

## Benefits

✅ **Automatic**: Runs weekly without manual intervention  
✅ **Efficient**: Skips already-completed stores  
✅ **Resilient**: Retries failed stores automatically  
✅ **Safe**: Can be run multiple times without duplicate work  
✅ **Monitored**: Logs all activity to database and CloudWatch  

## Manual Testing

You can test the Lambda handler locally:

```bash
cd apps/backend
npm run sync:historical:all:resilient -- --years 0.08
```

Or invoke it via AWS CLI after deployment:

```bash
aws lambda invoke \
  --function-name green-industry-sales-historical-backfill \
  --region us-west-2 \
  response.json
```

## Configuration

The backfill can be configured via environment variables in Lambda:

- `HISTORICAL_SYNC_YEARS`: Number of years to sync (default: `0.08` = ~1 month)

## Summary

The backfill is now set up to run automatically on a schedule. Once you deploy the Lambda function and connect it to the EventBridge rule, it will:

1. Run every Sunday at 3 AM UTC
2. Automatically skip stores that were recently synced
3. Only process stores that need backfill
4. Retry failed stores automatically
5. Log all activity for monitoring

This ensures your data stays up-to-date without manual intervention! 🎉






