import 'dotenv/config';
import { query, initDatabase } from '../db.js';
import { loadConfig } from '../config.js';
import fetch from 'node-fetch';
import { decryptCredentials } from '../utils/encryption.js';
import { getShippoCredentialForStore } from '../db.js';

async function checkMultipleTracking() {
  const config = loadConfig();
  initDatabase(config.databaseUrl);
  
  try {
    console.log('\n=== Checking for Orders with Multiple Tracking Numbers ===\n');
    
    // 1. Check current state
    const currentStats = await query<{
      total_orders: string;
      total_tracking: string;
      orders_with_multiple: string;
    }>(`
      SELECT 
        COUNT(DISTINCT order_id) as total_orders,
        COUNT(*) as total_tracking,
        COUNT(DISTINCT CASE WHEN cnt > 1 THEN order_id END) as orders_with_multiple
      FROM (
        SELECT order_id, COUNT(*) as cnt
        FROM order_tracking_numbers
        GROUP BY order_id
      ) subq
    `);
    
    console.log('Current State:');
    console.log(`  Orders with tracking: ${currentStats[0].total_orders}`);
    console.log(`  Total tracking numbers: ${currentStats[0].total_tracking}`);
    console.log(`  Orders with multiple tracking: ${currentStats[0].orders_with_multiple || '0'}`);
    const avgTracking = parseFloat(currentStats[0].total_tracking) / parseFloat(currentStats[0].total_orders);
    console.log(`  Average tracking per order: ${avgTracking.toFixed(2)}`);
    
    if (avgTracking <= 1.0) {
      console.log(`\n⚠️  Average is ${avgTracking.toFixed(2)} - we should have more tracking numbers if copy labels exist!`);
    }
    
    // 2. Check Shippo directly for copy labels
    console.log(`\n=== Checking Shippo for Copy Labels ===`);
    
    // Get Shippo credential for store 2
    const credentialId = await getShippoCredentialForStore(2);
    if (!credentialId) {
      console.log('No Shippo credential found for store 2');
      process.exit(0);
    }
    
    // Get and decrypt credential
    const credential = await query<{ encrypted_data: string }>(
      `SELECT encrypted_data FROM credentials WHERE id = $1 AND provider_type = 'shippo'`,
      [credentialId]
    );
    
    if (credential.length === 0) {
      console.log('Credential not found');
      process.exit(0);
    }
    
    const decrypted = await decryptCredentials(credential[0].encrypted_data);
    const apiKey = decrypted.apiKey as string;
    
    // Fetch recent transactions from Shippo
    console.log('Fetching recent transactions from Shippo...');
    const url = 'https://api.goshippo.com/transactions/?page=1&results=200';
    const response = await fetch(url, {
      headers: {
        'Authorization': `ShippoToken ${apiKey}`,
        'Content-Type': 'application/json',
      },
    });
    
    if (!response.ok) {
      console.log(`Error fetching from Shippo: ${response.status}`);
      process.exit(0);
    }
    
    const data = await response.json() as { results: any[] };
    const transactions = data.results || [];
    
    console.log(`Fetched ${transactions.length} transactions from Shippo\n`);
    
    // Group by order number (extracted from metadata)
    const orderGroups: Record<string, any[]> = {};
    
    transactions.forEach(tx => {
      const metadata = tx.metadata;
      if (typeof metadata === 'string' && metadata.includes('Order')) {
        // Extract order number from "Order 12345" or "Order 12345 copy"
        const match = metadata.match(/Order\s+(\d+)/i);
        if (match && match[1]) {
          const orderNum = match[1];
          if (!orderGroups[orderNum]) {
            orderGroups[orderNum] = [];
          }
          orderGroups[orderNum].push(tx);
        }
      }
    });
    
    // Find orders with multiple labels
    const ordersWithMultiple: Array<{ orderNum: string; count: number; statuses: string[]; tracking: string[] }> = [];
    
    Object.entries(orderGroups).forEach(([orderNum, txs]) => {
      // Filter out refunded/cancelled
      const validTxs = txs.filter(tx => {
        const status = (tx.status || '').toUpperCase();
        const excluded = ['CANCELLED', 'CANCELED', 'REFUNDED', 'REFUND', 'REFUNDPENDING', 'ERROR', 'FAILED', 'REJECTED', 'VOIDED', 'VOID'];
        return !excluded.some(ex => status.includes(ex));
      });
      
      if (validTxs.length > 1) {
        ordersWithMultiple.push({
          orderNum,
          count: validTxs.length,
          statuses: validTxs.map(t => t.status),
          tracking: validTxs.map(t => t.tracking_number).filter(Boolean),
        });
      }
    });
    
    console.log(`Found ${ordersWithMultiple.length} orders with multiple valid labels in Shippo\n`);
    
    if (ordersWithMultiple.length > 0) {
      console.log('Sample orders with multiple labels:');
      for (let idx = 0; idx < Math.min(10, ordersWithMultiple.length); idx++) {
        const order = ordersWithMultiple[idx];
        console.log(`\n${idx + 1}. Order ${order.orderNum}:`);
        console.log(`   Labels: ${order.count}`);
        console.log(`   Statuses: ${order.statuses.join(', ')}`);
        console.log(`   Tracking numbers: ${order.tracking.length > 0 ? order.tracking.join(', ') : 'N/A'}`);
        
        // Check if we have all of them stored
        const stored = await query<{ count: string }>(
          `SELECT COUNT(*) as count 
           FROM order_tracking_numbers otn
           JOIN orders o ON o.id = otn.order_id
           WHERE o.external_order_id = $1`,
          [order.orderNum]
        );
        
        const storedCount = parseInt(stored[0].count);
        if (storedCount < order.count) {
          console.log(`   ⚠️  Only ${storedCount} tracking number(s) stored (missing ${order.count - storedCount})`);
        } else {
          console.log(`   ✅ All ${storedCount} tracking number(s) stored`);
        }
      }
    }
    
    // 3. Summary
    console.log(`\n=== Summary ===`);
    console.log(`Orders in Shippo with multiple labels: ${ordersWithMultiple.length}`);
    console.log(`Current average tracking per order: ${avgTracking.toFixed(2)}`);
    
    if (ordersWithMultiple.length > 0 && avgTracking <= 1.0) {
      console.log(`\n⚠️  ISSUE FOUND: We have orders with multiple labels but average is only ${avgTracking.toFixed(2)}!`);
      console.log(`   We need to re-sync these orders to capture all tracking numbers.`);
    } else if (ordersWithMultiple.length === 0) {
      console.log(`\n✅ No orders with multiple labels found in recent Shippo transactions.`);
      console.log(`   This could mean:`);
      console.log(`   - Most orders have single labels`);
      console.log(`   - Or copy labels are in older transactions`);
    } else {
      console.log(`\n✅ Found multiple labels and they appear to be stored correctly.`);
    }
    
  } catch (error) {
    console.error('Error:', error instanceof Error ? error.message : 'Unknown');
    console.error(error);
    process.exit(1);
  }
  
  process.exit(0);
}

checkMultipleTracking();
