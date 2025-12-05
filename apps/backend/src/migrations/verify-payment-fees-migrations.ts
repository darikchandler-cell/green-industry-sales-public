/**
 * Verify Payment Processing Fees and Monthly Operational Costs Migrations
 */

import 'dotenv/config';
import { neon } from '@neondatabase/serverless';

const DATABASE_URL = process.env.NEON_DATABASE_URL;

if (!DATABASE_URL) {
  console.error('❌ NEON_DATABASE_URL environment variable is required');
  process.exit(1);
}

const sql = neon(DATABASE_URL);

async function verify() {
  console.log('🔍 Verifying migrations...\n');
  
  try {
    // Check payment_processing_fee column
    const paymentFeeCheck = await sql`
      SELECT column_name, data_type, column_default
      FROM information_schema.columns
      WHERE table_name = 'orders' AND column_name = 'payment_processing_fee'
    `;
    
    if (paymentFeeCheck.length > 0) {
      console.log('✅ payment_processing_fee column exists in orders table');
      console.log(`   Type: ${paymentFeeCheck[0].data_type}, Default: ${paymentFeeCheck[0].column_default || 'none'}\n`);
    } else {
      console.log('❌ payment_processing_fee column NOT found\n');
    }
    
    // Check monthly_operational_costs table
    const tableCheck = await sql`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = 'monthly_operational_costs'
    `;
    
    if (tableCheck.length > 0) {
      console.log('✅ monthly_operational_costs table exists');
      
      // Check columns
      const columns = await sql`
        SELECT column_name, data_type
        FROM information_schema.columns
        WHERE table_name = 'monthly_operational_costs'
        ORDER BY ordinal_position
      `;
      console.log(`   Columns: ${columns.map((c: any) => c.column_name).join(', ')}\n`);
    } else {
      console.log('❌ monthly_operational_costs table NOT found\n');
    }
    
    console.log('✅ Verification complete!');
  } catch (error) {
    console.error('❌ Verification failed:', error instanceof Error ? error.message : error);
    process.exit(1);
  }
}

verify();

