# Backfill Scheduler Setup

## Overview

The resilient historical backfill now runs automatically on a schedule via AWS EventBridge. This ensures that any missing orders are caught up weekly without manual intervention.

## Schedule

- **Frequency**: Weekly
- **Day**: Sunday
- **Time**: 3 AM UTC (Saturday 7 PM PST)
- **Duration**: Syncs last month (0.08 years) of orders
- **Behavior**: Automatically skips stores synced in last 24 hours

## Setup Steps

### 1. EventBridge Rule Created

The rule is created automatically by `scripts/setup-aws.sh`:
- **Rule Name**: `green-industry-sales-weekly-backfill`
- **Schedule**: `cron(0 3 ? * SUN *)` (Every Sunday at 3 AM UTC)

### 2. Deploy Lambda Function

You need to deploy the Lambda function that runs the backfill:

```bash
# Build the Lambda function
cd apps/backend
npm run build

# Package and deploy (use your existing Lambda deployment process)
# The handler is: src/sync/historicalSyncAllResilientLambda.ts
```

### 3. Add Lambda as EventBridge Target

After deploying the Lambda, add it as a target to the EventBridge rule:

```bash
# Get your AWS account ID
ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)

# Add Lambda as target
aws events put-targets \
  --rule green-industry-sales-weekly-backfill \
  --targets "Id=1,Arn=arn:aws:lambda:us-west-2:${ACCOUNT_ID}:function:green-industry-sales-historical-backfill" \
  --region us-west-2
```

### 4. Grant EventBridge Permission to Invoke Lambda

```bash
# Get Lambda function name
FUNCTION_NAME="green-industry-sales-historical-backfill"

# Add permission for EventBridge to invoke
aws lambda add-permission \
  --function-name $FUNCTION_NAME \
  --statement-id allow-eventbridge \
  --action 'lambda:InvokeFunction' \
  --principal events.amazonaws.com \
  --source-arn "arn:aws:events:us-west-2:${ACCOUNT_ID}:rule/green-industry-sales-weekly-backfill" \
  --region us-west-2
```

## Lambda Handler

The Lambda handler is located at:
- **File**: `apps/backend/src/sync/historicalSyncAllResilientLambda.ts`
- **Handler**: `handler`
- **Export**: `export { handler }`

## Configuration

The backfill can be configured via environment variables:

- `HISTORICAL_SYNC_YEARS`: Number of years to sync (default: `0.08` = ~1 month)

## How It Works

1. **EventBridge triggers** the Lambda every Sunday at 3 AM UTC
2. **Lambda runs** the resilient backfill script
3. **Script checks** each store's checkpoint
4. **Skips stores** synced in last 24 hours
5. **Syncs stores** that need backfill
6. **Retries** failed stores automatically (up to 2 times)
7. **Logs results** to `sync_log` table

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
  
  console.log('Recent Backfill Runs:');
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
# View Lambda logs
aws logs tail /aws/lambda/green-industry-sales-historical-backfill --follow --region us-west-2
```

### Check EventBridge Rule Status

```bash
aws events describe-rule \
  --name green-industry-sales-weekly-backfill \
  --region us-west-2
```

## Manual Trigger

You can also trigger the backfill manually:

```bash
# Via AWS CLI
aws lambda invoke \
  --function-name green-industry-sales-historical-backfill \
  --region us-west-2 \
  response.json

# Or locally
cd apps/backend
npm run sync:historical:all:resilient -- --years 0.08
```

## Benefits

1. **Automatic**: Runs weekly without manual intervention
2. **Efficient**: Skips already-completed stores
3. **Resilient**: Retries failed stores automatically
4. **Safe**: Can be run multiple times without duplicate work
5. **Monitored**: Logs all activity to database and CloudWatch

## Troubleshooting

### Lambda Not Running

1. Check EventBridge rule is enabled:
   ```bash
   aws events describe-rule --name green-industry-sales-weekly-backfill --region us-west-2
   ```

2. Check Lambda function exists:
   ```bash
   aws lambda get-function --function-name green-industry-sales-historical-backfill --region us-west-2
   ```

3. Check Lambda has permission:
   ```bash
   aws lambda get-policy --function-name green-industry-sales-historical-backfill --region us-west-2
   ```

### Backfill Not Skipping Stores

- Check that checkpoints are being updated correctly
- Verify `skipCompleted` parameter is `true` (default)
- Check sync_log table for recent runs

### Stores Not Syncing

- Check CloudWatch logs for errors
- Verify database connection
- Check store credentials in database
- Review sync_log table for error details






