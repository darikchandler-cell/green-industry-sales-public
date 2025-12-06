
import { config } from 'dotenv';
import { resolve } from 'path';
import { neon } from '@neondatabase/serverless';

// Load environment variables
config({ path: resolve(process.cwd(), '.env') });

const sql = neon(process.env.NEON_DATABASE_URL!);

async function checkOrders() {
  try {
    console.log('Checking Recent Orders...\n');

    const result = await sql`
      SELECT 
        o.id, 
        o.order_number, 
        o.placed_at, 
        s.platform, 
        s.name as store_name,
        o.total_gross
      FROM orders o
      JOIN stores s ON o.store_id = s.id
      ORDER BY o.placed_at DESC
      LIMIT 10
    `;

    if (result.length === 0) {
      console.log('No orders found.');
    } else {
      result.forEach(order => {
        console.log(`[${order.platform}] ${order.store_name} #${order.order_number}`);
        console.log(`  Placed: ${new Date(order.placed_at).toISOString()} (${new Date(order.placed_at).toLocaleString()})`);
        console.log(`  Total: $${order.total_gross}`);
        console.log('-'.repeat(30));
      });
    }

  } catch (error) {
    console.error('Error:', error);
  }
}

checkOrders();

