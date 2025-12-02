/**
 * Test script for Ollama SQL generation only (no database required)
 * This verifies that Ollama can generate valid SQL queries
 */

async function testOllamaSQLGeneration() {
  console.log('🧪 Testing Ollama SQL Generation...\n');

  // Test questions
  const testQuestions = [
    'What are the top 5 stores by total revenue?',
    'Show me total revenue for last month',
    'Which store has the most orders?',
    'What are the top 10 products by sales?',
  ];

  for (const question of testQuestions) {
    console.log(`\n📝 Question: "${question}"`);
    
    try {
      // Simulate the prompt that would be sent
      const prompt = `You are a SQL expert. Given the following database schema, convert the user's question into a PostgreSQL SELECT query.

Database Schema for Sales Intelligence Platform:

TABLES:
1. stores (id, code, name, platform, is_active, created_at)
2. orders (id, store_id, customer_id, external_order_id, order_number, 
          status, placed_at, updated_at, currency, total_gross, total_tax,
          total_shipping, total_discount, shipping_cost_actual, shipping_profit,
          customer_email, customer_name, shipping_country, shipping_state,
          shipping_city, shipping_postcode, created_at, updated_row_at)
3. order_items (id, order_id, raw_sku, normalized_sku, title, quantity,
               price_per_unit, line_subtotal, line_total, created_at)
4. customers (id, email, phone, first_name, last_name, company, 
             billing_country, billing_state, billing_city, billing_postcode,
             shipping_country, shipping_state, shipping_city, shipping_postcode,
             total_orders, total_revenue, first_order_date, last_order_date,
             created_at, updated_at)

User Question: ${question}

Generate a valid PostgreSQL SELECT query that answers this question. 
- Use proper JOINs when needed
- Use proper GROUP BY when aggregating
- Use ORDER BY and LIMIT when asking for "top" or "best"
- Return only the SQL query, no explanations or markdown
- End the query properly (no semicolon needed)
- Make sure the query is safe and read-only (SELECT only)

SQL Query:`;

      const response = await fetch('http://localhost:11434/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'llama3',
          prompt,
          stream: false,
          options: {
            temperature: 0.1,
            num_predict: 300,
          },
        }),
      });

      if (!response.ok) {
        throw new Error(`Ollama API error: ${response.statusText}`);
      }

      const data = await response.json();
      let sql = data.response?.trim() || '';

      // Clean up the SQL
      sql = sql.replace(/```sql\n?/gi, '').replace(/```\n?/g, '').trim();
      sql = sql.replace(/;+$/, '').trim();

      // Validate it's a SELECT query
      if (!sql.toUpperCase().startsWith('SELECT')) {
        console.error(`   ❌ Invalid SQL: Does not start with SELECT`);
        console.error(`   Response: ${sql.substring(0, 100)}...`);
        continue;
      }

      // Check for forbidden keywords
      const forbidden = ['DROP', 'DELETE', 'INSERT', 'UPDATE', 'ALTER', 'CREATE', 'TRUNCATE'];
      const hasForbidden = forbidden.some(keyword => sql.toUpperCase().includes(keyword));
      if (hasForbidden) {
        console.error(`   ❌ Invalid SQL: Contains forbidden keywords`);
        continue;
      }

      console.log(`   ✅ SQL Generated:`);
      console.log(`   ${sql.split('\n').map((line: string) => `   ${line}`).join('\n')}`);
      
    } catch (error) {
      console.error(`   ❌ Failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  console.log(`\n✅ SQL Generation Test Complete!\n`);
}

testOllamaSQLGeneration().catch((error) => {
  console.error('❌ Test failed:', error);
  process.exit(1);
});

