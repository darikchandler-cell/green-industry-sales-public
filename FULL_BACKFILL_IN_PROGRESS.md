# Full 3-Year Backfill In Progress

## Status

A full 3-year historical backfill has been started for all stores.

## Command

```bash
npm run sync:historical:all:resilient -- --years 3 --force
```

## What It Does

- **Syncs 3 years** of historical orders for all stores
- **Forces sync** even if stores were recently synced (--force flag)
- **Skips completed stores** automatically (resilient logic)
- **Retries failed stores** up to 2 times automatically
- **Processes all platforms**: WooCommerce, Shopify, Amazon, Walmart

## Expected Duration

Based on previous runs:
- **Average**: ~3 hours per store
- **Total stores**: 9 stores
- **Estimated total time**: ~27 hours (may vary based on order volume)

## Monitor Progress

### Check Process Status
```bash
ps aux | grep historicalSyncAllResilient
```

### Check Database Checkpoints
```bash
cd apps/backend && npx tsx check-status-simple.ts
```

### Check Sync Logs
```bash
cd apps/backend && npx tsx -e "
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
    WHERE run_type IN ('historical_sync_resilient', 'historical_sync_all', 'historical')
    ORDER BY started_at DESC
    LIMIT 5
  \`);
  
  console.log('Recent Backfill Runs:');
  logs.forEach(log => {
    const started = new Date(log.started_at).toLocaleString();
    const finished = log.finished_at ? new Date(log.finished_at).toLocaleString() : 'In Progress...';
    const status = log.status === 'success' ? '✅' : log.status === 'failed' ? '❌' : '⏳';
    console.log(\`\${status} \${started} - \${finished} (\${log.status})\`);
    if (log.details) {
      const d = typeof log.details === 'string' ? JSON.parse(log.details) : log.details;
      if (d.totalOrders) {
        console.log(\`   Orders: \${d.totalOrders}, Stores: \${d.storesProcessed || d.storesProcessed}\`);
      }
    }
  });
  
  process.exit(0);
})();
"
```

## What Happens

1. **Processes each store sequentially**
2. **Chunks data** into 30-day periods (WooCommerce) or 90-day periods (Shopify)
3. **Rate limits** API calls to avoid bans
4. **Retries** failed chunks up to 3 times
5. **Updates checkpoints** after each successful chunk
6. **Continues** even if some chunks fail
7. **Logs everything** to database and console

## Stores Being Synced

1. Big Irrigation (WooCommerce) - ~3,258 orders already in DB
2. Big Irrigation Canada (WooCommerce) - ~97 orders
3. FX Luminaire Lighting (WooCommerce) - ~27 orders
4. LVL - Low Voltage Lighting (WooCommerce) - ~8 orders
5. PLF - Pro Lawn Fertilizer (WooCommerce) - ~3 orders
6. Smart Sprinkler Supply (WooCommerce) - ~28 orders
7. Lighting Disty (Shopify) - ~429 orders
8. Walmart - ~26 orders
9. AWS Seller (Amazon) - No checkpoint (needs full backfill)

## Notes

- The process runs in the background
- It will continue even if the terminal is closed
- Checkpoints are updated after each chunk, so progress is saved
- If interrupted, you can resume by running the same command again (it will skip completed stores)

## Completion

When complete, you'll see:
- Summary of all stores processed
- Total orders synced
- Total items synced
- Any errors that occurred
- Duration of the sync






