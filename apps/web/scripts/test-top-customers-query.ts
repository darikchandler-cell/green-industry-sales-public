/**
 * Test the specific query: "Show me the top 10 customers by revenue"
 * This tests the SQL extraction fix for queries with complex WHERE clauses
 */

import { generateSQL } from '../lib/ai/sql-generator';
import { executeQuery } from '../lib/ai/query-executor';

async function testTopCustomersQuery() {
  console.log('🧪 Testing: "Show me the top 10 customers by revenue"\n');
  console.log('='.repeat(70));

  const question = 'Show me the top 10 customers by revenue';
  
  try {
    // Step 1: Generate SQL
    console.log('📝 Step 1: Generating SQL...');
    const sqlResult = await generateSQL(question, process.env.AI_PROVIDER || 'groq');
    
    if (sqlResult.error || !sqlResult.sql) {
      console.error('❌ SQL generation failed');
      console.error('   Error:', sqlResult.error);
      console.error('   Explanation:', sqlResult.explanation);
      process.exit(1);
    }
    
    console.log('✅ SQL generated successfully');
    console.log('\n📄 Generated SQL:');
    console.log('─'.repeat(70));
    console.log(sqlResult.sql);
    console.log('─'.repeat(70));
    
    // Validate SQL structure
    const sql = sqlResult.sql.toUpperCase();
    const hasSelect = sql.includes('SELECT');
    const hasFrom = sql.includes('FROM');
    const hasJoin = sql.includes('JOIN');
    const hasWhere = sql.includes('WHERE');
    const hasGroupBy = sql.includes('GROUP BY');
    const hasOrderBy = sql.includes('ORDER BY');
    const hasLimit = sql.includes('LIMIT');
    
    console.log('\n🔍 SQL Structure Validation:');
    console.log(`   SELECT: ${hasSelect ? '✅' : '❌'}`);
    console.log(`   FROM: ${hasFrom ? '✅' : '❌'}`);
    console.log(`   JOIN: ${hasJoin ? '✅' : '❌'}`);
    console.log(`   WHERE: ${hasWhere ? '✅' : '❌'}`);
    console.log(`   GROUP BY: ${hasGroupBy ? '✅' : '❌'}`);
    console.log(`   ORDER BY: ${hasOrderBy ? '✅' : '❌'}`);
    console.log(`   LIMIT: ${hasLimit ? '✅' : '❌'}`);
    
    // Check for balanced parentheses
    const openParens = (sqlResult.sql.match(/\(/g) || []).length;
    const closeParens = (sqlResult.sql.match(/\)/g) || []).length;
    console.log(`   Balanced parentheses: ${openParens === closeParens ? '✅' : '❌'} (${openParens} open, ${closeParens} close)`);
    
    // Step 2: Execute query
    console.log('\n📊 Step 2: Executing query...');
    const queryResult = await executeQuery(sqlResult.sql);
    
    console.log('✅ Query executed successfully');
    console.log(`   Rows returned: ${queryResult.rowCount}`);
    console.log(`   Execution time: ${queryResult.executionTime}ms`);
    console.log(`   Columns: ${queryResult.columns.join(', ')}`);
    
    if (queryResult.rowCount > 0) {
      console.log('\n📋 Sample Results (first 3 rows):');
      console.log('─'.repeat(70));
      queryResult.rows.slice(0, 3).forEach((row, idx) => {
        console.log(`\nRow ${idx + 1}:`);
        Object.entries(row).forEach(([key, value]) => {
          console.log(`   ${key}: ${value}`);
        });
      });
      console.log('─'.repeat(70));
    }
    
    console.log('\n✅ Test completed successfully!');
    return true;
  } catch (error) {
    console.error('\n❌ Test failed');
    console.error('   Error:', error instanceof Error ? error.message : error);
    if (error instanceof Error && error.stack) {
      console.error('\n   Stack trace:');
      console.error(error.stack);
    }
    process.exit(1);
  }
}

// Run the test
testTopCustomersQuery()
  .then(() => {
    console.log('\n🎉 All tests passed!');
    process.exit(0);
  })
  .catch((error) => {
    console.error('\n💥 Test script failed:', error);
    process.exit(1);
  });

