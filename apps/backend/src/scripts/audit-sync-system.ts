/**
 * Comprehensive Sync System Audit
 * 
 * Audits the sync system for issues between:
 * - Stores (credentials table → stores table)
 * - Database (checkpoints, transactions, constraints)
 * - Job Scheduler (EventBridge → Lambda)
 */

import { config } from 'dotenv';
config({ path: '.env' });

import { loadConfig } from '../config.js';
import { initDatabase, query } from '../db.js';
import { loadCredentialsFromDB } from '../utils/loadCredentialsFromDB.js';
import { logger } from '../utils/logger.js';

const log = logger.child({ operation: 'audit_sync_system' });

interface AuditResult {
  category: string;
  issue: string;
  severity: 'critical' | 'warning' | 'info';
  details: Record<string, unknown>;
  recommendation?: string;
}

const issues: AuditResult[] = [];

async function auditStoreCredentialConsistency(): Promise<void> {
  log.info('Auditing store-credential consistency...');
  
  // 1. Check if all active credentials have corresponding store records
  const credentials = await query<{
    id: number;
    provider_type: string;
    code: string;
    name: string;
    is_active: boolean;
  }>(
    `SELECT id, provider_type, code, name, is_active
     FROM credentials
     WHERE is_active = true
     ORDER BY provider_type, code`
  );
  
  const stores = await query<{
    id: number;
    platform: string;
    code: string;
    name: string;
    is_active: boolean;
  }>(
    `SELECT id, platform, code, name, is_active
     FROM stores
     ORDER BY platform, code`
  );
  
  // Map stores by platform+code
  const storeMap = new Map<string, typeof stores[0]>();
  for (const store of stores) {
    storeMap.set(`${store.platform}:${store.code}`, store);
  }
  
  // Check for credentials without stores
  for (const cred of credentials) {
    const key = `${cred.provider_type}:${cred.code}`;
    const store = storeMap.get(key);
    
    if (!store) {
      issues.push({
        category: 'store-credential-consistency',
        issue: `Credential exists but store record doesn't: ${cred.provider_type}/${cred.code}`,
        severity: 'info', // This is handled on-the-fly during sync
        details: {
          credentialId: cred.id,
          credentialCode: cred.code,
          credentialName: cred.name,
          providerType: cred.provider_type,
        },
        recommendation: 'Store will be created automatically on next sync. This is expected behavior.',
      });
    } else if (store.name !== cred.name) {
      issues.push({
        category: 'store-credential-consistency',
        issue: `Store name mismatch: credential="${cred.name}" vs store="${store.name}"`,
        severity: 'warning',
        details: {
          credentialId: cred.id,
          storeId: store.id,
          credentialCode: cred.code,
          credentialName: cred.name,
          storeName: store.name,
        },
        recommendation: 'Consider updating store name to match credential name for consistency.',
      });
    }
  }
  
  // Check for stores without active credentials
  for (const store of stores) {
    if (!store.is_active) continue;
    
    const matchingCred = credentials.find(
      c => c.provider_type === store.platform && c.code === store.code && c.is_active
    );
    
    if (!matchingCred) {
      issues.push({
        category: 'store-credential-consistency',
        issue: `Active store exists but no active credential: ${store.platform}/${store.code}`,
        severity: 'warning',
        details: {
          storeId: store.id,
          storeCode: store.code,
          storeName: store.name,
          platform: store.platform,
        },
        recommendation: 'This store will not be synced. Either deactivate the store or add an active credential.',
      });
    }
  }
  
  // 2. Verify inactive credentials are properly filtered
  const inactiveCreds = await query<{ count: string }>(
    `SELECT COUNT(*) as count
     FROM credentials
     WHERE is_active = false`
  );
  
  log.info('Store-credential consistency audit complete', {
    activeCredentials: credentials.length,
    stores: stores.length,
    inactiveCredentials: parseInt(inactiveCreds[0].count),
  });
}

async function auditCheckpointManagement(): Promise<void> {
  log.info('Auditing checkpoint management...');
  
  // 1. Check for stores without checkpoints
  const storesWithoutCheckpoints = await query<{
    store_id: number;
    platform: string;
    code: string;
    name: string;
  }>(
    `SELECT s.id as store_id, s.platform, s.code, s.name
     FROM stores s
     LEFT JOIN sync_checkpoint sc ON sc.store_id = s.id
     WHERE s.is_active = true
       AND sc.id IS NULL
     ORDER BY s.platform, s.code`
  );
  
  for (const store of storesWithoutCheckpoints) {
    issues.push({
      category: 'checkpoint-management',
      issue: `Active store without checkpoint: ${store.platform}/${store.code}`,
      severity: 'info', // Checkpoint will be created on first sync
      details: {
        storeId: store.store_id,
        storeCode: store.code,
        storeName: store.name,
        platform: store.platform,
      },
      recommendation: 'Checkpoint will be created automatically on first sync. This is expected for new stores.',
    });
  }
  
  // 2. Check for orphaned checkpoints (store deleted but checkpoint exists)
  const orphanedCheckpoints = await query<{
    checkpoint_id: number;
    store_id: number;
    last_synced_at: Date;
  }>(
    `SELECT sc.id as checkpoint_id, sc.store_id, sc.last_synced_at
     FROM sync_checkpoint sc
     LEFT JOIN stores s ON s.id = sc.store_id
     WHERE s.id IS NULL`
  );
  
  if (orphanedCheckpoints.length > 0) {
    issues.push({
      category: 'checkpoint-management',
      issue: `Orphaned checkpoints found: ${orphanedCheckpoints.length} checkpoint(s) without corresponding store`,
      severity: 'warning',
      details: {
        count: orphanedCheckpoints.length,
        checkpointIds: orphanedCheckpoints.map(c => c.checkpoint_id),
        storeIds: orphanedCheckpoints.map(c => c.store_id),
      },
      recommendation: 'These checkpoints should be cleaned up. They may indicate stores were deleted without CASCADE.',
    });
  }
  
  // 3. Check for checkpoints that are ahead of latest order date (potential missed orders)
  const checkpointsAheadOfOrders = await query<{
    store_id: number;
    platform: string;
    code: string;
    checkpoint_date: Date;
    latest_order_date: Date | null;
    days_ahead: number;
  }>(
    `SELECT 
      sc.store_id,
      s.platform,
      s.code,
      sc.last_synced_at as checkpoint_date,
      MAX(o.placed_at) as latest_order_date,
      EXTRACT(EPOCH FROM (sc.last_synced_at - COALESCE(MAX(o.placed_at), sc.last_synced_at))) / 86400 as days_ahead
     FROM sync_checkpoint sc
     JOIN stores s ON s.id = sc.store_id
     LEFT JOIN orders o ON o.store_id = sc.store_id
     WHERE s.is_active = true
     GROUP BY sc.store_id, s.platform, s.code, sc.last_synced_at
     HAVING MAX(o.placed_at) IS NOT NULL
       AND sc.last_synced_at > MAX(o.placed_at) + INTERVAL '1 day'
     ORDER BY days_ahead DESC`
  );
  
  for (const checkpoint of checkpointsAheadOfOrders) {
    issues.push({
      category: 'checkpoint-management',
      issue: `Checkpoint ahead of latest order: ${checkpoint.platform}/${checkpoint.code} (${Math.round(checkpoint.days_ahead)} days ahead)`,
      severity: 'warning',
      details: {
        storeId: checkpoint.store_id,
        storeCode: checkpoint.code,
        platform: checkpoint.platform,
        checkpointDate: checkpoint.checkpoint_date.toISOString(),
        latestOrderDate: checkpoint.latest_order_date?.toISOString() || null,
        daysAhead: Math.round(checkpoint.days_ahead),
      },
      recommendation: 'This may indicate orders were missed. Consider running a backfill for this store.',
    });
  }
  
  log.info('Checkpoint management audit complete', {
    storesWithoutCheckpoints: storesWithoutCheckpoints.length,
    orphanedCheckpoints: orphanedCheckpoints.length,
    checkpointsAheadOfOrders: checkpointsAheadOfOrders.length,
  });
}

async function auditEventBridgeLambda(): Promise<void> {
  log.info('Auditing EventBridge-Lambda integration...');
  
  // Note: This requires AWS CLI access, so we'll check what we can from code
  
  // 1. Verify EventBridge rule configuration in setup script
  const setupScript = await import('fs').then(fs => 
    fs.promises.readFile('scripts/setup-aws.sh', 'utf-8')
  ).catch(() => null);
  
  if (setupScript) {
    const hasNightlySyncRule = setupScript.includes('green-industry-sales-nightly-sync');
    const hasCorrectSchedule = setupScript.includes('cron(0 2 * * ? *)');
    
    if (!hasNightlySyncRule) {
      issues.push({
        category: 'eventbridge-lambda',
        issue: 'EventBridge rule for nightly sync not found in setup script',
        severity: 'critical',
        details: {},
        recommendation: 'Verify EventBridge rule is created in scripts/setup-aws.sh',
      });
    } else if (!hasCorrectSchedule) {
      issues.push({
        category: 'eventbridge-lambda',
        issue: 'EventBridge rule schedule may be incorrect',
        severity: 'warning',
        details: {},
        recommendation: 'Verify schedule is set to cron(0 2 * * ? *) (2 AM UTC daily)',
      });
    }
  }
  
  // 2. Verify Lambda target configuration in deploy script
  const deployScript = await import('fs').then(fs =>
    fs.promises.readFile('scripts/deploy-lambdas.sh', 'utf-8')
  ).catch(() => null);
  
  if (deployScript) {
    const hasLambdaTarget = deployScript.includes('put-targets') && deployScript.includes('nightly-sync');
    const hasLambdaPermission = deployScript.includes('add-permission') && deployScript.includes('eventbridge');
    
    if (!hasLambdaTarget) {
      issues.push({
        category: 'eventbridge-lambda',
        issue: 'Lambda target configuration not found in deploy script',
        severity: 'critical',
        details: {},
        recommendation: 'Verify put-targets command is in scripts/deploy-lambdas.sh',
      });
    }
    
    if (!hasLambdaPermission) {
      issues.push({
        category: 'eventbridge-lambda',
        issue: 'Lambda permission for EventBridge not found in deploy script',
        severity: 'critical',
        details: {},
        recommendation: 'Verify add-permission command is in scripts/deploy-lambdas.sh',
      });
    }
  }
  
  log.info('EventBridge-Lambda audit complete');
}

async function auditSyncExecution(): Promise<void> {
  log.info('Auditing sync execution flow...');
  
  // 1. Check for concurrent syncs (multiple running syncs)
  const runningSyncs = await query<{
    id: number;
    started_at: Date;
    run_type: string;
  }>(
    `SELECT id, started_at, run_type
     FROM sync_log
     WHERE status = 'running'
     ORDER BY started_at DESC`
  );
  
  if (runningSyncs.length > 1) {
    issues.push({
      category: 'sync-execution',
      issue: `Multiple concurrent syncs detected: ${runningSyncs.length} sync(s) in running state`,
      severity: 'warning',
      details: {
        count: runningSyncs.length,
        syncIds: runningSyncs.map(s => s.id),
        startedAts: runningSyncs.map(s => s.started_at.toISOString()),
      },
      recommendation: 'This may indicate syncs are not properly preventing concurrent execution. Check for stuck syncs.',
    });
  }
  
  // 2. Check for syncs that have been running too long (>2 hours)
  const stuckSyncs = await query<{
    id: number;
    started_at: Date;
    run_type: string;
    hours_running: number;
  }>(
    `SELECT 
      id,
      started_at,
      run_type,
      EXTRACT(EPOCH FROM (NOW() - started_at)) / 3600 as hours_running
     FROM sync_log
     WHERE status = 'running'
       AND started_at < NOW() - INTERVAL '2 hours'
     ORDER BY started_at ASC`
  );
  
  for (const sync of stuckSyncs) {
    issues.push({
      category: 'sync-execution',
      issue: `Stuck sync detected: Sync #${sync.id} running for ${Math.round(sync.hours_running)} hours`,
      severity: 'critical',
      details: {
        syncId: sync.id,
        startedAt: sync.started_at.toISOString(),
        hoursRunning: Math.round(sync.hours_running),
        runType: sync.run_type,
      },
      recommendation: 'This sync should be marked as failed. The cleanup logic in syncRunner should handle this.',
    });
  }
  
  // 3. Check for recent sync failures
  const recentFailures = await query<{
    id: number;
    started_at: Date;
    finished_at: Date | null;
    status: string;
    run_type: string;
  }>(
    `SELECT id, started_at, finished_at, status, run_type
     FROM sync_log
     WHERE run_type = 'nightly_sync'
       AND status IN ('failed', 'partial')
       AND started_at > NOW() - INTERVAL '7 days'
     ORDER BY started_at DESC
     LIMIT 10`
  );
  
  if (recentFailures.length > 0) {
    issues.push({
      category: 'sync-execution',
      issue: `Recent sync failures: ${recentFailures.length} failed/partial sync(s) in last 7 days`,
      severity: 'warning',
      details: {
        count: recentFailures.length,
        failures: recentFailures.map(f => ({
          id: f.id,
          status: f.status,
          startedAt: f.started_at.toISOString(),
        })),
      },
      recommendation: 'Review sync logs to identify root cause of failures.',
    });
  }
  
  log.info('Sync execution audit complete', {
    runningSyncs: runningSyncs.length,
    stuckSyncs: stuckSyncs.length,
    recentFailures: recentFailures.length,
  });
}

async function auditDatabaseTransactions(): Promise<void> {
  log.info('Auditing database transaction safety...');
  
  // 1. Check for orders without store (should be prevented by FK constraint)
  const orphanedOrders = await query<{ count: string }>(
    `SELECT COUNT(*) as count
     FROM orders o
     LEFT JOIN stores s ON s.id = o.store_id
     WHERE s.id IS NULL`
  );
  
  if (parseInt(orphanedOrders[0].count) > 0) {
    issues.push({
      category: 'database-transactions',
      issue: `Orphaned orders found: ${orphanedOrders[0].count} order(s) without corresponding store`,
      severity: 'critical',
      details: {
        count: parseInt(orphanedOrders[0].count),
      },
      recommendation: 'This should be impossible due to FK constraint. Investigate database integrity.',
    });
  }
  
  // 2. Check for order items without order (should be prevented by FK constraint)
  const orphanedItems = await query<{ count: string }>(
    `SELECT COUNT(*) as count
     FROM order_items oi
     LEFT JOIN orders o ON o.id = oi.order_id
     WHERE o.id IS NULL`
  );
  
  if (parseInt(orphanedItems[0].count) > 0) {
    issues.push({
      category: 'database-transactions',
      issue: `Orphaned order items found: ${orphanedItems[0].count} item(s) without corresponding order`,
      severity: 'critical',
      details: {
        count: parseInt(orphanedItems[0].count),
      },
      recommendation: 'This should be impossible due to FK constraint with CASCADE. Investigate database integrity.',
    });
  }
  
  // 3. Check for duplicate orders (should be prevented by unique constraint)
  const duplicateOrders = await query<{
    store_id: number;
    external_order_id: string;
    count: string;
  }>(
    `SELECT store_id, external_order_id, COUNT(*) as count
     FROM orders
     GROUP BY store_id, external_order_id
     HAVING COUNT(*) > 1`
  );
  
  if (duplicateOrders.length > 0) {
    issues.push({
      category: 'database-transactions',
      issue: `Duplicate orders found: ${duplicateOrders.length} duplicate(s)`,
      severity: 'critical',
      details: {
        count: duplicateOrders.length,
        duplicates: duplicateOrders.map(d => ({
          storeId: d.store_id,
          externalOrderId: d.external_order_id,
          count: parseInt(d.count),
        })),
      },
      recommendation: 'This should be impossible due to unique constraint. Investigate database integrity.',
    });
  }
  
  // 4. Check for duplicate order items (should be prevented by unique constraint)
  const duplicateItems = await query<{
    order_id: number;
    raw_sku: string;
    count: string;
  }>(
    `SELECT order_id, raw_sku, COUNT(*) as count
     FROM order_items
     GROUP BY order_id, raw_sku
     HAVING COUNT(*) > 1`
  );
  
  if (duplicateItems.length > 0) {
    issues.push({
      category: 'database-transactions',
      issue: `Duplicate order items found: ${duplicateItems.length} duplicate(s)`,
      severity: 'critical',
      details: {
        count: duplicateItems.length,
        duplicates: duplicateItems.map(d => ({
          orderId: d.order_id,
          rawSku: d.raw_sku,
          count: parseInt(d.count),
        })),
      },
      recommendation: 'This should be impossible due to unique constraint. Investigate database integrity.',
    });
  }
  
  log.info('Database transaction safety audit complete', {
    orphanedOrders: parseInt(orphanedOrders[0].count),
    orphanedItems: parseInt(orphanedItems[0].count),
    duplicateOrders: duplicateOrders.length,
    duplicateItems: duplicateItems.length,
  });
}

async function auditErrorHandling(): Promise<void> {
  log.info('Auditing error handling and logging...');
  
  // 1. Check for sync logs without finished_at (should be updated on completion)
  const incompleteSyncs = await query<{
    id: number;
    started_at: Date;
    status: string;
    run_type: string;
  }>(
    `SELECT id, started_at, status, run_type
     FROM sync_log
     WHERE finished_at IS NULL
       AND status != 'running'
     ORDER BY started_at DESC
     LIMIT 10`
  );
  
  if (incompleteSyncs.length > 0) {
    issues.push({
      category: 'error-handling',
      issue: `Sync logs without finished_at: ${incompleteSyncs.length} sync(s)`,
      severity: 'warning',
      details: {
        count: incompleteSyncs.length,
        syncs: incompleteSyncs.map(s => ({
          id: s.id,
          status: s.status,
          startedAt: s.started_at.toISOString(),
        })),
      },
      recommendation: 'Sync logs should always have finished_at set. This may indicate error handling issues.',
    });
  }
  
  // 2. Check for syncs with status 'running' but no recent activity
  const staleRunningSyncs = await query<{
    id: number;
    started_at: Date;
    run_type: string;
    hours_old: number;
  }>(
    `SELECT 
      id,
      started_at,
      run_type,
      EXTRACT(EPOCH FROM (NOW() - started_at)) / 3600 as hours_old
     FROM sync_log
     WHERE status = 'running'
       AND started_at < NOW() - INTERVAL '1 hour'
     ORDER BY started_at ASC`
  );
  
  if (staleRunningSyncs.length > 0) {
    issues.push({
      category: 'error-handling',
      issue: `Stale running syncs: ${staleRunningSyncs.length} sync(s) in running state for >1 hour`,
      severity: 'warning',
      details: {
        count: staleRunningSyncs.length,
        syncs: staleRunningSyncs.map(s => ({
          id: s.id,
          hoursOld: Math.round(s.hours_old),
          startedAt: s.started_at.toISOString(),
        })),
      },
      recommendation: 'These syncs should be cleaned up by the stuck sync detection logic.',
    });
  }
  
  log.info('Error handling audit complete', {
    incompleteSyncs: incompleteSyncs.length,
    staleRunningSyncs: staleRunningSyncs.length,
  });
}

async function auditDataIntegrity(): Promise<void> {
  log.info('Auditing data integrity...');
  
  // 1. Verify foreign key constraints (check for violations)
  // Note: We already checked for orphaned records in auditDatabaseTransactions
  
  // 2. Check for stores with orders but no checkpoint (should have checkpoint after first sync)
  const storesWithOrdersButNoCheckpoint = await query<{
    store_id: number;
    platform: string;
    code: string;
    order_count: string;
  }>(
    `SELECT 
      s.id as store_id,
      s.platform,
      s.code,
      COUNT(o.id) as order_count
     FROM stores s
     JOIN orders o ON o.store_id = s.id
     LEFT JOIN sync_checkpoint sc ON sc.store_id = s.id
     WHERE s.is_active = true
       AND sc.id IS NULL
     GROUP BY s.id, s.platform, s.code
     HAVING COUNT(o.id) > 0`
  );
  
  if (storesWithOrdersButNoCheckpoint.length > 0) {
    issues.push({
      category: 'data-integrity',
      issue: `Stores with orders but no checkpoint: ${storesWithOrdersButNoCheckpoint.length} store(s)`,
      severity: 'warning',
      details: {
        count: storesWithOrdersButNoCheckpoint.length,
        stores: storesWithOrdersButNoCheckpoint.map(s => ({
          storeId: s.store_id,
          platform: s.platform,
          code: s.code,
          orderCount: parseInt(s.order_count),
        })),
      },
      recommendation: 'These stores have orders but no checkpoint. This may indicate checkpoint creation failed.',
    });
  }
  
  log.info('Data integrity audit complete', {
    storesWithOrdersButNoCheckpoint: storesWithOrdersButNoCheckpoint.length,
  });
}

async function main() {
  try {
    log.info('Starting comprehensive sync system audit...');
    
    const appConfig = loadConfig();
    initDatabase(appConfig.databaseUrl);
    
    // Run all audits
    await auditStoreCredentialConsistency();
    await auditCheckpointManagement();
    await auditEventBridgeLambda();
    await auditSyncExecution();
    await auditDatabaseTransactions();
    await auditErrorHandling();
    await auditDataIntegrity();
    
    // Print summary
    console.log('\n' + '='.repeat(80));
    console.log('SYNC SYSTEM AUDIT RESULTS');
    console.log('='.repeat(80) + '\n');
    
    const critical = issues.filter(i => i.severity === 'critical');
    const warnings = issues.filter(i => i.severity === 'warning');
    const info = issues.filter(i => i.severity === 'info');
    
    console.log(`Total Issues Found: ${issues.length}`);
    console.log(`  Critical: ${critical.length}`);
    console.log(`  Warnings: ${warnings.length}`);
    console.log(`  Info: ${info.length}\n`);
    
    if (critical.length > 0) {
      console.log('CRITICAL ISSUES:');
      console.log('-'.repeat(80));
      critical.forEach((issue, i) => {
        console.log(`\n${i + 1}. [${issue.category}] ${issue.issue}`);
        console.log(`   Details: ${JSON.stringify(issue.details, null, 2)}`);
        if (issue.recommendation) {
          console.log(`   Recommendation: ${issue.recommendation}`);
        }
      });
      console.log('');
    }
    
    if (warnings.length > 0) {
      console.log('WARNINGS:');
      console.log('-'.repeat(80));
      warnings.forEach((issue, i) => {
        console.log(`\n${i + 1}. [${issue.category}] ${issue.issue}`);
        console.log(`   Details: ${JSON.stringify(issue.details, null, 2)}`);
        if (issue.recommendation) {
          console.log(`   Recommendation: ${issue.recommendation}`);
        }
      });
      console.log('');
    }
    
    if (info.length > 0 && info.length <= 10) {
      console.log('INFO:');
      console.log('-'.repeat(80));
      info.forEach((issue, i) => {
        console.log(`\n${i + 1}. [${issue.category}] ${issue.issue}`);
        if (issue.recommendation) {
          console.log(`   Recommendation: ${issue.recommendation}`);
        }
      });
      console.log('');
    } else if (info.length > 10) {
      console.log(`INFO: ${info.length} informational issues (not shown, mostly expected behaviors)\n`);
    }
    
    if (issues.length === 0) {
      console.log('✅ No issues found! Sync system appears to be healthy.\n');
    }
    
    process.exit(critical.length > 0 ? 1 : 0);
  } catch (error) {
    log.error('Audit failed', error as Error);
    console.error('❌ Audit failed:', error);
    process.exit(1);
  }
}

// Run if called directly
if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('audit-sync-system.ts')) {
  main();
}

export { main as auditSyncSystem };

