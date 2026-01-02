# Nightly Sync Retry & Email Notification Setup

## Overview

The nightly sync now includes:
1. **Automatic retry logic** - Retries failed syncs up to 3 times with exponential backoff
2. **Email notifications** - Sends alerts when syncs fail
3. **Detailed error reporting** - Includes sync log IDs and error details

## Retry Logic

### Configuration
- **Max Retries**: 3 attempts
- **Base Delay**: 5 seconds
- **Backoff Strategy**: Exponential (5s, 10s, 20s)

### How It Works

1. **First Attempt**: Runs sync immediately
2. **On Failure**: Waits 5 seconds, retries
3. **Second Failure**: Waits 10 seconds, retries
4. **Third Failure**: Waits 20 seconds, retries
5. **Final Failure**: Sends critical alert email and logs error

### Retry Scope

The retry logic wraps the entire `syncAllStores` operation, so:
- If the entire sync fails (e.g., database connection), it retries
- Individual store failures are handled separately (see below)

## Email Notifications

### When Emails Are Sent

1. **Individual Store Failures**
   - Sent for each store that fails
   - Includes: store name, platform, error count, orders processed, sample error
   - Severity: Warning

2. **Multiple Store Failures**
   - Sent when 2+ stores fail
   - Includes: total stores, failed stores, successful stores, total errors
   - Severity: Warning

3. **Complete Sync Failure**
   - Sent when ALL stores fail and no orders were processed
   - Includes: total stores, failed stores, total errors, sync log ID
   - Severity: Critical

4. **System Failure (After Retries)**
   - Sent when the entire sync system fails after all retries
   - Includes: error message, timestamp, sync log ID, retry count
   - Severity: Critical
   - Includes link to sync log (if available)

### Email Recipients

- **To**: `alerts@hollowventures.com`
- **From**: Configured in `ALERT_EMAIL_FROM` environment variable
- **Subject**: `[SEVERITY] Title - Revnitic Alerts`

## Error Handling Flow

```
┌─────────────────┐
│ Start Sync      │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Attempt 1       │
└────────┬────────┘
         │
    ┌────┴────┐
    │ Success?│
    └────┬────┘
         │
    ┌────┴────┐
    │   No    │
    └────┬────┘
         │
         ▼
┌─────────────────┐
│ Wait 5s         │
│ Attempt 2       │
└────────┬────────┘
         │
    ┌────┴────┐
    │ Success?│
    └────┬────┘
         │
    ┌────┴────┐
    │   No    │
    └────┬────┘
         │
         ▼
┌─────────────────┐
│ Wait 10s        │
│ Attempt 3       │
└────────┬────────┘
         │
    ┌────┴────┐
    │ Success?│
    └────┬────┘
         │
    ┌────┴────┐
    │   No    │
    └────┬────┘
         │
         ▼
┌─────────────────┐
│ Send Critical   │
│ Alert Email     │
│ Log Error       │
└─────────────────┘
```

## Individual Store Failures

Even if the overall sync succeeds, individual stores may fail. These are handled separately:

1. **Store-Level Retries**: Each store sync has its own retry logic (in `syncOrders.ts`)
2. **Email Alerts**: Individual alerts sent for each failed store
3. **Summary Alert**: If multiple stores fail, a summary alert is sent

## Monitoring

### Check Sync Status

```bash
cd apps/backend
npm run sync:orders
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
    LIMIT 10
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
    }
  });
  
  process.exit(0);
})();
"
```

### Check for Failed Syncs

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
    console.log(\`⚠️  Found \${failed.length} failed sync(s) in last 7 days:\\n\`);
    failed.forEach(log => {
      const started = new Date(log.started_at);
      console.log(\`   ❌ \${started.toLocaleString()}\`);
      if (log.details) {
        const d = typeof log.details === 'string' ? JSON.parse(log.details) : log.details;
        if (d.error) {
          console.log(\`      Error: \${d.error}\`);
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

## Configuration

### Environment Variables

- `ALERT_EMAIL_FROM`: Email address to send alerts from (default: `reports@revnitic.com`)
- `NEON_DATABASE_URL`: Database connection string

### Retry Configuration

To modify retry behavior, edit `apps/backend/src/sync/syncRunner.ts`:

```typescript
const summaries = await retrySync(
  () => syncAllStores(config, true),
  3, // Max retries (change this)
  5000, // Base delay in ms (change this)
  'sync_all_stores'
);
```

## Testing

### Test Retry Logic

You can test the retry logic by temporarily causing a failure:

```typescript
// In syncRunner.ts, temporarily add:
if (Math.random() > 0.5) {
  throw new Error('Test failure');
}
```

### Test Email Notifications

```bash
cd apps/backend
npm run send:alert:critical
npm run send:alert:warning
npm run send:alert:info
```

## Summary

✅ **Retry Logic**: 3 attempts with exponential backoff (5s, 10s, 20s)  
✅ **Email Alerts**: Sent for individual store failures, multiple failures, and complete system failures  
✅ **Error Logging**: All failures logged to `sync_log` table with details  
✅ **Monitoring**: Easy to check sync status and failed syncs  

The nightly sync is now robust and will automatically retry on failure, with email notifications to keep you informed of any issues.






