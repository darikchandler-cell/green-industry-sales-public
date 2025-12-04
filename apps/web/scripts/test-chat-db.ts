/**
 * Test Chat Database Connectivity
 * Tests both AI chat endpoints to ensure they work with the database
 */

import { query } from '../lib/db';
import { executeQuery } from '../lib/ai/query-executor';
import { generateSQL } from '../lib/ai/sql-generator';

async function testDatabaseConnection() {
  console.log('\n🔍 Testing Database Connection...\n');
  
  try {
    const result = await query('SELECT 1 as test');
    console.log('✅ Database connection successful');
    console.log('   Result:', result);
    return true;
  } catch (error) {
    console.error('❌ Database connection failed');
    console.error('   Error:', error instanceof Error ? error.message : error);
    return false;
  }
}

async function testQueryExecutor() {
  console.log('\n🔍 Testing Query Executor...\n');
  
  try {
    // Test with a simple query
    const result = await executeQuery('SELECT COUNT(*) as total FROM orders LIMIT 1');
    console.log('✅ Query executor works');
    console.log('   Columns:', result.columns);
    console.log('   Row count:', result.rowCount);
    console.log('   Execution time:', result.executionTime, 'ms');
    if (result.rows.length > 0) {
      console.log('   Sample row:', result.rows[0]);
    }
    return true;
  } catch (error) {
    console.error('❌ Query executor failed');
    console.error('   Error:', error instanceof Error ? error.message : error);
    return false;
  }
}

async function testSQLGeneration(provider: 'ollama' | 'groq' = 'ollama') {
  console.log(`\n🔍 Testing SQL Generation with ${provider}...\n`);
  
  try {
    const question = 'How many orders do we have?';
    const result = await generateSQL(question, provider);
    
    if (result.error || !result.sql) {
      console.error(`❌ SQL generation failed with ${provider}`);
      console.error('   Error:', result.error);
      console.error('   Explanation:', result.explanation);
      return false;
    }
    
    console.log(`✅ SQL generation successful with ${provider}`);
    console.log('   Question:', question);
    console.log('   Generated SQL:', result.sql);
    console.log('   Explanation:', result.explanation);
    
    // Try to execute the generated SQL
    try {
      const queryResult = await executeQuery(result.sql);
      console.log('   ✅ Generated SQL executed successfully');
      console.log('   Row count:', queryResult.rowCount);
      console.log('   Execution time:', queryResult.executionTime, 'ms');
      return true;
    } catch (execError) {
      console.error('   ❌ Generated SQL execution failed');
      console.error('   Error:', execError instanceof Error ? execError.message : execError);
      return false;
    }
  } catch (error) {
    console.error(`❌ SQL generation failed with ${provider}`);
    console.error('   Error:', error instanceof Error ? error.message : error);
    return false;
  }
}

async function testFullChatFlow(provider: 'ollama' | 'groq' = 'ollama') {
  console.log(`\n🔍 Testing Full Chat Flow with ${provider}...\n`);
  
  try {
    const question = 'What is the total number of orders?';
    
    // Step 1: Generate SQL
    console.log('   Step 1: Generating SQL...');
    const sqlResult = await generateSQL(question, provider);
    
    if (sqlResult.error || !sqlResult.sql) {
      console.error(`   ❌ SQL generation failed`);
      console.error('   Error:', sqlResult.error);
      return false;
    }
    console.log('   ✅ SQL generated:', sqlResult.sql);
    
    // Step 2: Execute query
    console.log('   Step 2: Executing query...');
    const queryResult = await executeQuery(sqlResult.sql);
    console.log('   ✅ Query executed successfully');
    console.log('   Results:', queryResult.rowCount, 'rows');
    console.log('   Execution time:', queryResult.executionTime, 'ms');
    
    return true;
  } catch (error) {
    console.error(`   ❌ Full chat flow failed with ${provider}`);
    console.error('   Error:', error instanceof Error ? error.message : error);
    return false;
  }
}

async function main() {
  console.log('🚀 Starting Chat Database Tests\n');
  console.log('='.repeat(50));
  
  const results = {
    dbConnection: false,
    queryExecutor: false,
    sqlGenOllama: false,
    sqlGenGroq: false,
    fullFlowOllama: false,
    fullFlowGroq: false,
  };
  
  // Test 1: Database connection
  results.dbConnection = await testDatabaseConnection();
  
  if (!results.dbConnection) {
    console.log('\n❌ Database connection failed. Cannot continue tests.');
    process.exit(1);
  }
  
  // Test 2: Query executor
  results.queryExecutor = await testQueryExecutor();
  
  // Test 3: SQL generation with Ollama
  results.sqlGenOllama = await testSQLGeneration('ollama');
  
  // Test 4: SQL generation with Groq (if available)
  try {
    results.sqlGenGroq = await testSQLGeneration('groq');
  } catch (error) {
    console.log('\n⚠️  Groq not available, skipping Groq tests');
  }
  
  // Test 5: Full chat flow with Ollama
  if (results.sqlGenOllama) {
    results.fullFlowOllama = await testFullChatFlow('ollama');
  }
  
  // Test 6: Full chat flow with Groq (if available)
  if (results.sqlGenGroq) {
    results.fullFlowGroq = await testFullChatFlow('groq');
  }
  
  // Summary
  console.log('\n' + '='.repeat(50));
  console.log('\n📊 Test Summary\n');
  console.log('Database Connection:', results.dbConnection ? '✅' : '❌');
  console.log('Query Executor:', results.queryExecutor ? '✅' : '❌');
  console.log('SQL Gen (Ollama):', results.sqlGenOllama ? '✅' : '❌');
  console.log('SQL Gen (Groq):', results.sqlGenGroq ? '✅' : '⚠️  Not tested');
  console.log('Full Flow (Ollama):', results.fullFlowOllama ? '✅' : '❌');
  console.log('Full Flow (Groq):', results.fullFlowGroq ? '✅' : '⚠️  Not tested');
  
  const allCritical = results.dbConnection && results.queryExecutor;
  const ollamaWorks = results.sqlGenOllama && results.fullFlowOllama;
  
  console.log('\n' + '='.repeat(50));
  if (allCritical && ollamaWorks) {
    console.log('\n✅ All critical tests passed! Chat is working with the database.');
    if (results.sqlGenGroq && results.fullFlowGroq) {
      console.log('✅ Both Ollama and Groq are working!');
    } else {
      console.log('⚠️  Ollama is working, but Groq needs configuration.');
    }
  } else {
    console.log('\n❌ Some tests failed. Please check the errors above.');
    process.exit(1);
  }
}

// Run tests
main().catch((error) => {
  console.error('\n❌ Test script failed:', error);
  process.exit(1);
});
