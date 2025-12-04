/**
 * Quick test of Ollama and Groq providers
 */

import { generateSQL } from '../lib/ai/sql-generator';

async function testProvider(provider: 'ollama' | 'groq', question: string) {
  console.log(`\n${'='.repeat(60)}`);
  console.log(`Testing ${provider.toUpperCase()}`);
  console.log(`${'='.repeat(60)}\n`);
  
  console.log(`Question: "${question}"\n`);
  
  const startTime = Date.now();
  
  try {
    const result = await generateSQL(question, provider);
    const duration = Date.now() - startTime;
    
    if (result.error || !result.sql) {
      console.error(`❌ ${provider} failed:`);
      console.error(`   Error: ${result.error}`);
      console.error(`   Explanation: ${result.explanation}`);
      return false;
    }
    
    console.log(`✅ ${provider} succeeded in ${duration}ms`);
    console.log(`   Generated SQL: ${result.sql}`);
    console.log(`   Explanation: ${result.explanation}`);
    return true;
  } catch (error) {
    const duration = Date.now() - startTime;
    console.error(`❌ ${provider} failed after ${duration}ms:`);
    console.error(`   Error: ${error instanceof Error ? error.message : error}`);
    return false;
  }
}

async function main() {
  console.log('🚀 Testing AI Providers\n');
  
  const testQuestion = 'How many orders do we have?';
  
  const results = {
    ollama: false,
    groq: false,
  };
  
  // Test Ollama
  results.ollama = await testProvider('ollama', testQuestion);
  
  // Test Groq
  results.groq = await testProvider('groq', testQuestion);
  
  // Summary
  console.log(`\n${'='.repeat(60)}`);
  console.log('📊 Test Summary');
  console.log(`${'='.repeat(60)}\n`);
  console.log(`Ollama: ${results.ollama ? '✅ PASSED' : '❌ FAILED'}`);
  console.log(`Groq:   ${results.groq ? '✅ PASSED' : '❌ FAILED'}\n`);
  
  if (results.ollama && results.groq) {
    console.log('✅ Both providers are working correctly!');
    process.exit(0);
  } else {
    console.log('⚠️  Some providers failed. Check errors above.');
    process.exit(1);
  }
}

main().catch((error) => {
  console.error('\n❌ Test script failed:', error);
  process.exit(1);
});

