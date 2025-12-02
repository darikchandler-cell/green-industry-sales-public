/**
 * Test script for Ollama AI Chat integration
 * Tests SQL generation and execution
 */

import { generateSQL } from '../lib/ai/sql-generator';
import { executeQuery } from '../lib/ai/query-executor';

async function testOllamaAI() {
  console.log('🧪 Testing Ollama AI Chat Integration...\n');

  // Test 1: Check Ollama connection
  console.log('1️⃣ Testing Ollama connection...');
  try {
    const response = await fetch('http://localhost:11434/api/tags');
    if (!response.ok) {
      throw new Error(`Ollama not responding: ${response.statusText}`);
    }
    const data = await response.json();
    console.log(`   ✅ Ollama is running`);
    console.log(`   📦 Available models: ${data.models.map((m: any) => m.name).join(', ')}\n`);
  } catch (error) {
    console.error(`   ❌ Ollama connection failed:`, error);
    console.error(`   💡 Make sure Ollama is running: brew services start ollama\n`);
    process.exit(1);
  }

  // Test 2: Generate SQL from natural language
  console.log('2️⃣ Testing SQL generation...');
  const testQuestion = 'What are the top 5 stores by total revenue?';
  console.log(`   Question: "${testQuestion}"`);
  
  try {
    const sqlResult = await generateSQL(testQuestion);
    
    if (sqlResult.error || !sqlResult.sql) {
      console.error(`   ❌ SQL generation failed:`);
      console.error(`   Error: ${sqlResult.error}`);
      console.error(`   Explanation: ${sqlResult.explanation}`);
      process.exit(1);
    }

    console.log(`   ✅ SQL generated successfully`);
    console.log(`   SQL: ${sqlResult.sql}\n`);

    // Test 3: Execute the query
    console.log('3️⃣ Testing query execution...');
    try {
      const queryResult = await executeQuery(sqlResult.sql);
      console.log(`   ✅ Query executed successfully`);
      console.log(`   Rows returned: ${queryResult.rowCount}`);
      console.log(`   Execution time: ${queryResult.executionTime}ms`);
      console.log(`   Columns: ${queryResult.columns.join(', ')}`);
      
      if (queryResult.rowCount > 0) {
        console.log(`   Sample result:`, JSON.stringify(queryResult.rows[0], null, 2));
      }
      console.log(`\n✅ All tests passed! Ollama AI Chat is working correctly.\n`);
    } catch (error) {
      console.error(`   ❌ Query execution failed:`);
      console.error(`   Error: ${error instanceof Error ? error.message : 'Unknown error'}`);
      console.error(`   SQL: ${sqlResult.sql}`);
      process.exit(1);
    }
  } catch (error) {
    console.error(`   ❌ SQL generation failed:`);
    console.error(`   Error: ${error instanceof Error ? error.message : 'Unknown error'}`);
    process.exit(1);
  }
}

// Run the test
testOllamaAI().catch((error) => {
  console.error('❌ Test failed:', error);
  process.exit(1);
});

