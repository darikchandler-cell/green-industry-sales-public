/**
 * Test OpenAI provider
 */

import { generateSQL } from '../lib/ai/sql-generator';

async function testOpenAI() {
  console.log('🚀 Testing OpenAI Provider\n');
  console.log('='.repeat(60));
  
  const question = 'How many orders do we have?';
  console.log(`Question: "${question}"\n`);
  
  const startTime = Date.now();
  
  try {
    const result = await generateSQL(question, 'openai');
    const duration = Date.now() - startTime;
    
    if (result.error || !result.sql) {
      console.error('❌ OpenAI failed:');
      console.error(`   Error: ${result.error}`);
      console.error(`   Explanation: ${result.explanation}`);
      process.exit(1);
    }
    
    console.log(`✅ OpenAI succeeded in ${duration}ms`);
    console.log(`   Generated SQL: ${result.sql}`);
    console.log(`   Explanation: ${result.explanation}`);
    console.log('\n✅ OpenAI is working correctly!');
    process.exit(0);
  } catch (error) {
    const duration = Date.now() - startTime;
    console.error(`❌ OpenAI failed after ${duration}ms:`);
    console.error(`   Error: ${error instanceof Error ? error.message : error}`);
    process.exit(1);
  }
}

testOpenAI();

