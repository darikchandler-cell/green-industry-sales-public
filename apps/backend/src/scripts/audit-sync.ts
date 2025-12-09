/**
 * Sync Audit Script
 * 
 * Queries the database to check the current sync status across all stores.
 */

import { config } from 'dotenv';
config({ path: '.env' });

import { initDatabase, query } from '../db.js';
import { loadConfig } from '../config.js';
import { loadCredentialsFromDB } from '../utils/loadCredentialsFromDB.js';

interface SyncLogRow {
  id: number;
  run_type: string;
  started_at: Date;
  finished_at: Date | null;
  status: string;
  details: string | null;
}

interface StoreRow {
  id: number;
  platform: string;
  code: string;
  name: string;
  is_active: boolean;
}

interface CheckpointRow {
  store_id: number;
  last_synced_at: Date;
}

interface OrderStats {
  store_id: number;
  platform: string;
  store_name: string;
  order_count: string;
  earliest_order: Date | null;
  latest_order: Date | null;
  total_revenue: string;
}

async function auditSync() {
  console.log('🔍 SYNC AUDIT REPORT');
  console.log('='.repeat(60));
  console.log(`Date: ${new Date().toISOString()}\n`);

  try {
    // Initialize database
    const appConfig = loadConfig();
    initDatabase(appConfig.databaseUrl);

    // 1. Check sync logs (last 10)
    console.log('\n📋 RECENT SYNC LOGS (Last 10):');
    console.log('-'.repeat(60));
    
    const syncLogs = await query<SyncLogRow>(
      `SELECT id, run_type, started_at, finished_at, status, details
       FROM sync_log
       ORDER BY started_at DESC
       LIMIT 10`
    );

    if (syncLogs.length === 0) {
      console.log('⚠️  No sync logs found. Sync may have never been run.\n');
    } else {
      for (const log of syncLogs) {
        const duration = log.finished_at
          ? `(${Math.round((new Date(log.finished_at).getTime() - new Date(log.started_at).getTime()) / 1000)}s)`
          : '(running)';
        const status = log.status === 'success' ? '✅' : log.status === 'partial' ? '⚠️' : log.status === 'running' ? '🔄' : '❌';
        console.log(`${status} ${log.run_type} - ${new Date(log.started_at).toLocaleString()} ${duration}`);
        if (log.details) {
          try {
            const details = JSON.parse(log.details);
            if (details.totalOrders) console.log(`   Orders: ${details.totalOrders}, Items: ${details.totalItems || 'N/A'}`);
            if (details.storesProcessed) console.log(`   Stores: ${details.storesProcessed}`);
            if (details.errors) console.log(`   Errors: ${details.errors}`);
          } catch {
            // Not JSON, skip
          }
        }
      }
    }

    // 2. Check stores
    console.log('\n🏪 STORES IN DATABASE:');
    console.log('-'.repeat(60));
    
    const stores = await query<StoreRow>(
      `SELECT id, platform, code, name, is_active
       FROM stores
       ORDER BY platform, code`
    );

    if (stores.length === 0) {
      console.log('⚠️  No stores found in database.\n');
    } else {
      for (const store of stores) {
        const status = store.is_active ? '✅' : '❌';
        console.log(`${status} ${store.platform.toUpperCase().padEnd(12)} ${store.code.padEnd(25)} ${store.name}`);
      }
    }

    // 3. Check sync checkpoints
    console.log('\n⏱️  SYNC CHECKPOINTS:');
    console.log('-'.repeat(60));
    
    const checkpoints = await query<CheckpointRow & { platform: string; code: string }>(
      `SELECT sc.store_id, sc.last_synced_at, s.platform, s.code
       FROM sync_checkpoint sc
       JOIN stores s ON s.id = sc.store_id
       ORDER BY sc.last_synced_at DESC`
    );

    if (checkpoints.length === 0) {
      console.log('⚠️  No sync checkpoints found. No stores have been synced yet.\n');
    } else {
      const now = Date.now();
      for (const cp of checkpoints) {
        const lastSynced = new Date(cp.last_synced_at);
        const hoursSince = Math.round((now - lastSynced.getTime()) / (1000 * 60 * 60));
        const status = hoursSince < 24 ? '🟢' : hoursSince < 72 ? '🟡' : '🔴';
        console.log(`${status} ${cp.platform.toUpperCase().padEnd(12)} ${cp.code.padEnd(25)} Last: ${lastSynced.toLocaleString()} (${hoursSince}h ago)`);
      }
    }

    // 4. Check orders per store
    console.log('\n📦 ORDERS BY STORE:');
    console.log('-'.repeat(60));
    
    const orderStats = await query<OrderStats>(
      `SELECT 
        s.id as store_id,
        s.platform,
        s.name as store_name,
        COUNT(o.id) as order_count,
        MIN(o.placed_at) as earliest_order,
        MAX(o.placed_at) as latest_order,
        COALESCE(SUM(o.total_gross), 0) as total_revenue
       FROM stores s
       LEFT JOIN orders o ON o.store_id = s.id
       GROUP BY s.id, s.platform, s.name
       ORDER BY order_count DESC`
    );

    let totalOrders = 0;
    let totalRevenue = 0;
    for (const stat of orderStats) {
      const count = parseInt(stat.order_count);
      const revenue = parseFloat(stat.total_revenue);
      totalOrders += count;
      totalRevenue += revenue;
      
      const status = count > 0 ? '✅' : '⚠️';
      console.log(`${status} ${stat.platform.toUpperCase().padEnd(12)} ${stat.store_name}`);
      console.log(`   Orders: ${count.toLocaleString()}, Revenue: $${revenue.toLocaleString(undefined, { minimumFractionDigits: 2 })}`);
      if (stat.earliest_order && stat.latest_order) {
        console.log(`   Range: ${new Date(stat.earliest_order).toLocaleDateString()} - ${new Date(stat.latest_order).toLocaleDateString()}`);
      }
    }

    console.log('\n📊 TOTALS:');
    console.log(`   Total Orders: ${totalOrders.toLocaleString()}`);
    console.log(`   Total Revenue: $${totalRevenue.toLocaleString(undefined, { minimumFractionDigits: 2 })}`);

    // 5. Check credentials available
    console.log('\n🔐 CREDENTIALS STATUS:');
    console.log('-'.repeat(60));
    
    try {
      const creds = await loadCredentialsFromDB();
      console.log(`✅ WooCommerce: ${creds.wooStores.length} stores configured`);
      creds.wooStores.forEach(s => console.log(`   - ${s.name} (${s.code})`));
      console.log(`✅ Shopify: ${creds.shopifyStores.length} stores configured`);
      creds.shopifyStores.forEach(s => console.log(`   - ${s.name} (${s.code})`));
      console.log(`✅ Amazon: ${creds.amazonStores.length} accounts configured`);
      creds.amazonStores.forEach(s => console.log(`   - ${s.name} (${s.code})`));
      console.log(`✅ Walmart: ${creds.walmartStores.length} accounts configured`);
      creds.walmartStores.forEach(s => console.log(`   - ${s.name} (${s.code})`));
    } catch (error) {
      console.log(`❌ Failed to load credentials: ${error instanceof Error ? error.message : error}`);
    }

    // 6. Recent errors check
    console.log('\n🚨 RECENT SYNC ERRORS (if any):');
    console.log('-'.repeat(60));
    
    const errorLogs = await query<SyncLogRow>(
      `SELECT id, run_type, started_at, finished_at, status, details
       FROM sync_log
       WHERE status IN ('failed', 'partial')
       ORDER BY started_at DESC
       LIMIT 5`
    );

    if (errorLogs.length === 0) {
      console.log('✅ No recent sync errors found.\n');
    } else {
      for (const log of errorLogs) {
        console.log(`❌ ${log.run_type} - ${new Date(log.started_at).toLocaleString()} - Status: ${log.status}`);
        if (log.details) {
          try {
            const details = JSON.parse(log.details);
            if (details.errors && Array.isArray(details.errors)) {
              details.errors.slice(0, 3).forEach((err: string) => console.log(`   - ${err}`));
            }
          } catch {
            console.log(`   Details: ${log.details.substring(0, 200)}`);
          }
        }
      }
    }

    // 7. Summary/Recommendations
    console.log('\n💡 RECOMMENDATIONS:');
    console.log('-'.repeat(60));
    
    const recommendations: string[] = [];
    
    if (syncLogs.length === 0) {
      recommendations.push('Run initial sync: cd apps/backend && npm run sync:orders');
    }
    
    if (stores.length === 0) {
      recommendations.push('No stores in DB. Run sync to create store records.');
    }
    
    const storesWithNoOrders = orderStats.filter(s => parseInt(s.order_count) === 0);
    if (storesWithNoOrders.length > 0) {
      recommendations.push(`${storesWithNoOrders.length} store(s) have no orders - may need sync or credential fix`);
    }
    
    const staleCheckpoints = checkpoints.filter(cp => {
      const hoursSince = (Date.now() - new Date(cp.last_synced_at).getTime()) / (1000 * 60 * 60);
      return hoursSince > 72;
    });
    if (staleCheckpoints.length > 0) {
      recommendations.push(`${staleCheckpoints.length} store(s) haven't synced in 72+ hours`);
    }

    if (recommendations.length === 0) {
      console.log('✅ All systems appear to be functioning normally.');
    } else {
      recommendations.forEach((rec, i) => console.log(`${i + 1}. ${rec}`));
    }

    console.log('\n' + '='.repeat(60));
    console.log('Audit complete.');
    
  } catch (error) {
    console.error('\n❌ Audit failed:', error instanceof Error ? error.message : error);
    process.exit(1);
  }
}

auditSync();

