# Sync Consistency Fix

## Problem Identified

The backfill process was completing successfully but **exiting normally** after finishing. This is expected behavior for a batch job, but the user wanted it to:
1. Run more consistently
2. Skip already-completed stores
3. Automatically retry failed stores
4. Resume from where it left off

## Root Cause

The original `historicalSyncAll.ts` script:
- ✅ Works correctly as a one-time batch job
- ✅ Processes all stores and exits
- ❌ Doesn't skip already-completed stores
- ❌ Doesn't retry failed stores automatically
- ❌ Always processes all stores even if recently synced

## Solution: Resilient Backfill Script

Created `historicalSyncAllResilient.ts` with:

### Features

1. **Smart Skipping**
   - Checks checkpoint age before syncing
   - Skips stores synced in last 24 hours (configurable)
   - Shows which stores were skipped and why

2. **Automatic Retries**
   - Retries failed stores up to 2 times (configurable)
   - Exponential backoff between retries
   - Continues processing other stores even if one fails

3. **Resume Capability**
   - Can be run multiple times safely
   - Only processes stores that need syncing
   - Won't duplicate work

4. **Better Error Handling**
   - Continues processing even if some stores fail
   - Reports which stores failed and why
   - Provides detailed summary at end

## Usage

### Basic (Skip Completed Stores)
```bash
npm run sync:historical:all:resilient -- --years 0.08
```

### Force Sync All Stores
```bash
npm run sync:historical:all:resilient -- --years 0.08 --force
```

### Sync Specific Platform
```bash
npm run sync:historical:all:resilient -- --platform woocommerce --years 0.08
```

## Comparison

### Original Script (`sync:historical:all`)
- ✅ Simple and fast
- ❌ Always processes all stores
- ❌ No retry logic
- ❌ No skip logic

### Resilient Script (`sync:historical:all:resilient`)
- ✅ Skips completed stores
- ✅ Retries failed stores
- ✅ Can resume safely
- ✅ Better error reporting
- ⚠️ Slightly more complex

## When to Use Each

### Use Original (`sync:historical:all`)
- Initial full backfill
- When you want to force sync all stores
- One-time batch operations

### Use Resilient (`sync:historical:all:resilient`)
- Regular maintenance syncs
- After interruptions
- When you want to avoid duplicate work
- Production environments

## Regular Sync Status

The **nightly sync** (`syncRunner.ts`) runs via AWS Lambda and:
- ✅ Runs automatically via EventBridge schedule
- ✅ Syncs only new orders since last checkpoint
- ✅ Uses the fixed checkpoint logic (always advances)

The nightly sync is separate from the backfill and should work consistently.

## Next Steps

1. ✅ Use resilient script for maintenance: `npm run sync:historical:all:resilient`
2. ✅ Monitor nightly sync logs in AWS CloudWatch
3. ✅ Check sync checkpoints regularly: `npx tsx check-status-simple.ts`

## Monitoring

Check backfill status:
```bash
cd apps/backend && npx tsx check-status-simple.ts
```

Check if process is running:
```bash
ps aux | grep historicalSyncAll
```






