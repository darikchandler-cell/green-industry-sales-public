# Nightly Sync - Enhanced with Retries & Email Notifications

## ✅ Implementation Complete

The nightly sync now includes:
1. **Automatic retry logic** - Retries failed syncs up to 3 times
2. **Email notifications** - Sends alerts when syncs fail
3. **Detailed error reporting** - Includes sync log IDs and error details

## Retry Logic

### Configuration
- **Max Retries**: 3 attempts
- **Base Delay**: 5 seconds
- **Backoff Strategy**: Exponential (5s, 10s, 20s)

### How It Works

```
Attempt 1 → Fail → Wait 5s → Attempt 2 → Fail → Wait 10s → Attempt 3 → Fail → Send Alert
```

The retry logic wraps the entire `syncAllStores` operation, so if the entire sync fails (e.g., database connection issue), it will automatically retry.

## Email Notifications

### When Emails Are Sent

1. **Individual Store Failures**
   - **When**: A single store fails during sync
   - **Severity**: Warning
   - **Includes**: Store name, platform, error count, orders processed, sample error

2. **Multiple Store Failures**
   - **When**: 2+ stores fail during sync
   - **Severity**: Warning
   - **Includes**: Total stores, failed stores, successful stores, total errors, total orders

3. **Complete Sync Failure**
   - **When**: ALL stores fail and no orders were processed
   - **Severity**: Critical
   - **Includes**: Total stores, failed stores, total errors, sync log ID

4. **System Failure (After Retries)**
   - **When**: The entire sync system fails after all 3 retry attempts
   - **Severity**: Critical
   - **Includes**: Error message, timestamp, sync log ID, retry count, link to sync log

### Email Recipients

- **To**: `alerts@hollowventures.com`
- **From**: Configured in `ALERT_EMAIL_FROM` environment variable
- **Subject Format**: `[SEVERITY] Title - Revnitic Alerts`

## Code Changes

### Added Retry Function

```typescript
async function retrySync<T>(
  operation: () => Promise<T>,
  maxRetries: number = 3,
  baseDelay: number = 5000,
  operationName: string = 'sync'
): Promise<T>
```

### Enhanced Error Handling

- Wraps `syncAllStores` with retry logic
- Sends email alerts at appropriate severity levels
- Logs all retry attempts
- Includes sync log IDs in alerts

## Testing

### Test the Sync

```bash
cd apps/backend
npm run sync:orders
```

### Test Email Notifications

```bash
cd apps/backend
npm run send:alert:critical
npm run send:alert:warning
npm run send:alert:info
```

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
    WHERE run_type = 'nightly_sync'
    ORDER BY started_at DESC
    LIMIT 5
  \`);
  
  console.log('Recent Nightly Syncs:');
  logs.forEach(log => {
    const started = new Date(log.started_at);
    const finished = log.finished_at ? new Date(log.finished_at) : null;
    const status = log.status === 'success' ? '✅' : log.status === 'failed' ? '❌' : '⏳';
    console.log(\`\${status} \${started.toLocaleString()} - \${log.status}\`);
    if (log.details) {
      const d = typeof log.details === 'string' ? JSON.parse(log.details) : log.details;
      if (d.totalOrders) {
        console.log(\`   Orders: \${d.totalOrders}, Errors: \${d.totalErrors || 0}\`);
      }
      if (d.retriesExhausted) {
        console.log(\`   ⚠️  Retries exhausted\`);
      }
    }
  });
  
  process.exit(0);
})();
"
```

## Monitoring

### Check for Failed Syncs

The system automatically:
- ✅ Retries failed syncs up to 3 times
- ✅ Sends email alerts on failure
- ✅ Logs all attempts to database
- ✅ Includes sync log IDs in alerts

### Manual Check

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
  
  const failed = await query(\`
    SELECT id, started_at, finished_at, details
    FROM sync_log
    WHERE run_type = 'nightly_sync'
      AND status = 'failed'
      AND started_at > NOW() - INTERVAL '7 days'
    ORDER BY started_at DESC
  \`);
  
  if (failed.length > 0) {
    console.log(\`⚠️  Found \${failed.length} failed sync(s) in last 7 days:\`);
    failed.forEach(log => {
      const started = new Date(log.started_at);
      console.log(\`   ❌ \${started.toLocaleString()} (ID: \${log.id})\`);
      if (log.details) {
        const d = typeof log.details === 'string' ? JSON.parse(log.details) : log.details;
        if (d.error) {
          console.log(\`      Error: \${d.error}\`);
        }
        if (d.retriesExhausted) {
          console.log(\`      ⚠️  All retries exhausted\`);
        }
      }
    });
  } else {
    console.log('✅ No failed syncs in last 7 days');
  }
  
  process.exit(0);
})();
"
```

## Summary

✅ **Retry Logic**: 3 attempts with exponential backoff (5s, 10s, 20s)  
✅ **Email Alerts**: Sent for individual store failures, multiple failures, and complete system failures  
✅ **Error Logging**: All failures logged to `sync_log` table with details  
✅ **Monitoring**: Easy to check sync status and failed syncs  
✅ **Tested**: Sync runs successfully with retry logic in place  

The nightly sync is now robust and will automatically retry on failure, with email notifications to keep you informed of any issues.






