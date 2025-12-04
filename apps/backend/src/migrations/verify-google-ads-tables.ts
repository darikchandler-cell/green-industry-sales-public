/**
 * Verify Google Ads tables were created
 */

import { neon } from '@neondatabase/serverless';

async function verify() {
  const databaseUrl = process.env.NEON_DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('NEON_DATABASE_URL environment variable is required');
  }

  const sql = neon(databaseUrl);

  try {
    const result = await sql`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' 
        AND table_name IN ('google_ads_store_associations', 'google_ads_spend')
      ORDER BY table_name
    `;

    console.log('\n✅ Google Ads Tables Verification:');
    console.log('=====================================\n');
    
    if (result.length === 2) {
      console.log('✅ google_ads_store_associations - EXISTS');
      console.log('✅ google_ads_spend - EXISTS\n');
      
      // Check table structures
      const assocColumns = await sql`
        SELECT column_name, data_type 
        FROM information_schema.columns 
        WHERE table_name = 'google_ads_store_associations'
        ORDER BY ordinal_position
      `;
      
      const spendColumns = await sql`
        SELECT column_name, data_type 
        FROM information_schema.columns 
        WHERE table_name = 'google_ads_spend'
        ORDER BY ordinal_position
      `;
      
      console.log('📋 google_ads_store_associations columns:');
      assocColumns.forEach((col: any) => {
        console.log(`   - ${col.column_name} (${col.data_type})`);
      });
      
      console.log('\n📋 google_ads_spend columns:');
      spendColumns.forEach((col: any) => {
        console.log(`   - ${col.column_name} (${col.data_type})`);
      });
      
      console.log('\n✨ All tables created successfully!');
    } else {
      console.log('⚠️  Some tables are missing:');
      result.forEach((row: any) => console.log(`   - ${row.table_name}`));
      const expected = ['google_ads_store_associations', 'google_ads_spend'];
      const found = result.map((r: any) => r.table_name);
      const missing = expected.filter(t => !found.includes(t));
      missing.forEach(t => console.log(`   ❌ ${t} - MISSING`));
    }
  } catch (error) {
    console.error('❌ Error verifying tables:', error);
    throw error;
  }
}

verify()
  .then(() => process.exit(0))
  .catch(error => {
    console.error('Verification failed:', error);
    process.exit(1);
  });

