# Historical Order Sync Guide

## Overview

The historical sync system safely syncs 3 years (or any period) of historical orders from all platforms without getting banned. It uses:

- **Rate Limiting**: Platform-specific request throttling
- **Date Chunking**: Breaks large date ranges into smaller chunks
- **Exponential Backoff**: Retries with increasing delays on rate limit errors
- **Progress Tracking**: Saves checkpoints after each successful chunk
- **Resume Capability**: Can resume from last checkpoint if interrupted

## Platform Rate Limits

| Platform | Requests/Second | Chunk Size | Notes |
|----------|----------------|------------|-------|
| WooCommerce | 2 req/sec | 30 days | Conservative limit |
| Shopify | 2 req/sec | 30 days | Respects bucket refill |
| Amazon SP-API | 0.5 req/sec | 7 days | Very strict quotas |
| Walmart | 1 req/sec | 14 days | Moderate limits |

## Usage

### Basic Historical Sync

```bash
# Sync 3 years of WooCommerce orders
npm run sync:historical -- --platform woocommerce --store smart-sprinkler --years 3

# Sync 2 years of Shopify orders
npm run sync:historical -- --platform shopify --store my-store --years 2

# Sync 1 year
npm run sync:historical -- --platform woocommerce --store smart-sprinkler --years 1
```

### Testing Strategy

**Start Small, Scale Up:**

1. **Test with 1 week** (verify everything works):
   ```bash
   # Temporarily modify yearsAgo() or use a recent date
   # Or manually set startDate in historicalSync.ts
   ```

2. **Test with 1 month** (verify rate limiting):
   ```bash
   npm run sync:historical -- --platform woocommerce --store smart-sprinkler --years 0.08
   # (0.08 years ≈ 1 month)
   ```

3. **Test with 3 months** (verify chunking):
   ```bash
   npm run sync:historical -- --platform woocommerce --store smart-sprinkler --years 0.25
   ```

4. **Full 3 years** (production):
   ```bash
   npm run sync:historical -- --platform woocommerce --store smart-sprinkler --years 3
   ```

## How It Works

### 1. Date Chunking

The system automatically breaks the date range into chunks:
- **WooCommerce**: 30-day chunks
- **Shopify**: 30-day chunks  
- **Amazon**: 7-day chunks (more conservative)
- **Walmart**: 14-day chunks

For 3 years (1095 days):
- WooCommerce: ~37 chunks
- Shopify: ~37 chunks
- Amazon: ~157 chunks
- Walmart: ~79 chunks

### 2. Rate Limiting

Each platform has a `RateLimiter` that ensures:
- Minimum time between requests
- No burst requests that could trigger bans
- Automatic throttling based on platform limits

### 3. Retry Logic

- **Rate Limit Errors (429)**: Exponential backoff (1s, 2s, 4s, ...)
- **Other Errors**: Linear backoff (1s, 2s, 3s, ...)
- **Max Retries**: 3 attempts per chunk
- **Jitter**: Random delay added to prevent thundering herd

### 4. Progress Tracking

- Checkpoint saved after each successful chunk
- Uses latest order date (not chunk end date)
- Can resume from last checkpoint if interrupted
- Stored in `sync_checkpoint` table

### 5. Error Handling

- Individual chunk failures don't stop the entire sync
- Errors are logged and counted
- Failed chunks are skipped (can be retried later)
- 5-second delay after chunk errors before continuing

## Monitoring

### Check Progress

```sql
-- See current checkpoint for a store
SELECT sc.*, s.name, s.code 
FROM sync_checkpoint sc
JOIN stores s ON s.id = sc.store_id
WHERE s.code = 'smart-sprinkler';
```

### View Sync Logs

```bash
# Check CloudWatch logs (if running in Lambda)
aws logs tail /aws/lambda/green-industry-sales-sync --region us-west-2 --follow

# Or check local logs
tail -f logs/sync.log
```

### Estimate Time

For 3 years of data:
- **WooCommerce**: ~37 chunks × 30 seconds/chunk = ~18 minutes
- **Shopify**: ~37 chunks × 30 seconds/chunk = ~18 minutes
- **Amazon**: ~157 chunks × 60 seconds/chunk = ~2.6 hours
- **Walmart**: ~79 chunks × 45 seconds/chunk = ~59 minutes

*Times are estimates and depend on order volume*

## Best Practices

1. **Run During Off-Peak Hours**: If possible, run historical syncs during low-traffic periods
2. **Monitor Rate Limits**: Watch for 429 errors in logs
3. **Start with One Store**: Test with one store before syncing all
4. **Verify Data**: Spot-check a few orders after sync completes
5. **Keep Logs**: Save logs for troubleshooting

## Troubleshooting

### Rate Limit Errors

If you see frequent 429 errors:
- The rate limits might be too aggressive for your API tier
- Reduce `RATE_LIMITS` in `rateLimiter.ts`
- Increase delays between chunks

### Chunk Failures

If chunks are failing:
- Check API credentials are valid
- Verify network connectivity
- Check if API has changed (endpoints, authentication)
- Review error messages in logs

### Resume After Interruption

The sync automatically resumes from the last checkpoint. To manually reset:

```sql
-- Clear checkpoint to restart from beginning
DELETE FROM sync_checkpoint WHERE store_id = (SELECT id FROM stores WHERE code = 'smart-sprinkler');
```

## Safety Features

✅ **Rate Limiting**: Prevents API bans  
✅ **Exponential Backoff**: Handles temporary rate limits  
✅ **Chunking**: Limits data per request  
✅ **Progress Tracking**: Can resume if interrupted  
✅ **Error Isolation**: One chunk failure doesn't stop entire sync  
✅ **Logging**: Full audit trail of all operations  

## Next Steps

After historical sync completes:

1. Verify data quality:
   ```sql
   SELECT COUNT(*) FROM orders;
   SELECT COUNT(*) FROM order_items;
   SELECT MIN(placed_at), MAX(placed_at) FROM orders;
   ```

2. Run regular syncs:
   - Nightly syncs will continue from the checkpoint
   - Only new orders will be fetched going forward

3. Generate reports:
   - Historical data is now available for all reports
   - Weekly/monthly/quarterly/yearly summaries will include full history

