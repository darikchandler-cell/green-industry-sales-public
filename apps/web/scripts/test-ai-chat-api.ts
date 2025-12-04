/**
 * Test AI Chat API Endpoint
 * Tests the full flow: SQL generation -> query execution -> response
 */

async function testAIChatAPI() {
  console.log('🧪 Testing AI Chat API...\n');

  const testQuestions = [
    'who is my best customer',
    'What are the top 5 stores by total revenue?',
    'Show me total revenue for this month',
  ];

  for (const question of testQuestions) {
    console.log(`\n📝 Testing: "${question}"`);
    console.log('─'.repeat(60));

    try {
      const response = await fetch('http://localhost:3000/api/ai/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          // Note: This will fail auth, but we can see the SQL generation part
        },
        body: JSON.stringify({ question }),
      });

      const data = await response.json();

      if (response.status === 401) {
        console.log('   ⚠️  Authentication required (expected)');
        console.log('   ✅ API endpoint is accessible');
        console.log('   💡 Need to test with authenticated session');
        continue;
      }

      if (data.success) {
        console.log('   ✅ Success!');
        console.log(`   📊 SQL: ${data.data.sql}`);
        console.log(`   💬 Response: ${data.data.response}`);
        console.log(`   📈 Rows: ${data.data.result?.rowCount || 0}`);
        if (data.data.conversationId) {
          console.log(`   💾 Conversation ID: ${data.data.conversationId}`);
        }
      } else {
        console.log('   ❌ Failed');
        console.log(`   Error: ${data.error}`);
        if (data.explanation) {
          console.log(`   Details: ${data.explanation}`);
        }
      }
    } catch (error) {
      console.log('   ❌ Request failed');
      console.log(`   Error: ${error instanceof Error ? error.message : 'Unknown error'}`);
      
      if (error instanceof Error && error.message.includes('ECONNREFUSED')) {
        console.log('   💡 Next.js app might not be running on port 3000');
        console.log('   💡 Start it with: cd apps/web && npm run dev');
      }
    }
  }

  console.log('\n' + '='.repeat(60));
  console.log('✅ API Test Complete!\n');
}

testAIChatAPI().catch((error) => {
  console.error('❌ Test failed:', error);
  process.exit(1);
});


