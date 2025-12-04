import 'dotenv/config';
import { logger } from '../utils/logger';

const SHIPPO_API_KEY = 'REDACTED_SHIPPO_TOKEN';

async function testShippoAPI() {
  const log = logger.child({ operation: 'test_shippo_api' });
  
  try {
    // Test 1: Fetch recent transactions
    log.info('Fetching recent transactions from Shippo...');
    const url = new URL('https://api.goshippo.com/transactions/');
    url.searchParams.set('page', '1');
    url.searchParams.set('results', '50');
    
    const response = await fetch(url.toString(), {
      headers: {
        'Authorization': `ShippoToken ${SHIPPO_API_KEY}`,
        'Content-Type': 'application/json',
      },
    });
    
    if (!response.ok) {
      const errorText = await response.text();
      log.error('Shippo API error', { 
        status: response.status, 
        statusText: response.statusText,
        error: errorText 
      });
      return;
    }
    
    const data = await response.json() as {
      results: any[];
      next?: string;
      count?: number;
    };
    
    log.info('Shippo API connection successful', {
      totalTransactions: data.count || data.results?.length || 0,
      returned: data.results?.length || 0,
      hasMore: !!data.next,
    });
    
    // Show sample transactions
    if (data.results && data.results.length > 0) {
      log.info('Sample transactions:', {
        count: Math.min(5, data.results.length),
      });
      
      data.results.slice(0, 5).forEach((tx, idx) => {
        console.log(`\n--- Transaction ${idx + 1} ---`);
        console.log('Object ID:', tx.object_id);
        console.log('Status:', tx.status);
        console.log('Rate Amount:', tx.rate?.amount);
        console.log('Tracking Number:', tx.tracking_number);
        console.log('Metadata:', JSON.stringify(tx.metadata || {}, null, 2));
        console.log('Order ID (from metadata):', tx.metadata?.order_id);
        console.log('Order Number (from metadata):', tx.metadata?.order_number);
        console.log('Created:', tx.object_created);
      });
      
      // Check for order IDs in metadata
      const transactionsWithOrderId = data.results.filter(t => 
        t.metadata?.order_id || t.metadata?.order_number
      );
      
      log.info('Transactions with order IDs in metadata', {
        count: transactionsWithOrderId.length,
        total: data.results.length,
        percentage: ((transactionsWithOrderId.length / data.results.length) * 100).toFixed(1) + '%',
      });
      
      // Show unique order IDs
      const orderIds = new Set<string>();
      data.results.forEach(t => {
        if (t.metadata?.order_id) orderIds.add(t.metadata.order_id);
        if (t.metadata?.order_number) orderIds.add(t.metadata.order_number);
      });
      
      log.info('Unique order IDs found', {
        count: orderIds.size,
        sample: Array.from(orderIds).slice(0, 10),
      });
      
      // Check status distribution
      const statusCounts: Record<string, number> = {};
      data.results.forEach(t => {
        const status = t.status || 'UNKNOWN';
        statusCounts[status] = (statusCounts[status] || 0) + 1;
      });
      
      log.info('Transaction status distribution', statusCounts);
      
    } else {
      log.warn('No transactions found in Shippo account');
    }
    
    // Test 2: Try searching by a sample order ID if we found any
    if (data.results && data.results.length > 0) {
      const sampleTx = data.results[0];
      const sampleOrderId = sampleTx.metadata?.order_id || sampleTx.metadata?.order_number;
      
      if (sampleOrderId) {
        log.info('Testing search by order ID', { orderId: sampleOrderId });
        
        const searchUrl = new URL('https://api.goshippo.com/transactions/');
        searchUrl.searchParams.set('metadata', JSON.stringify({ order_id: sampleOrderId }));
        
        const searchResponse = await fetch(searchUrl.toString(), {
          headers: {
            'Authorization': `ShippoToken ${SHIPPO_API_KEY}`,
            'Content-Type': 'application/json',
          },
        });
        
        if (searchResponse.ok) {
          const searchData = await searchResponse.json() as {
            results: any[];
            count?: number;
          };
          
          log.info('Search by order_id result', {
            orderId: sampleOrderId,
            found: searchData.results?.length || 0,
            total: searchData.count || 0,
          });
        } else {
          log.warn('Search by order_id failed', {
            status: searchResponse.status,
            orderId: sampleOrderId,
          });
        }
      }
    }
    
  } catch (error) {
    log.error('Error testing Shippo API', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
  }
}

testShippoAPI()
  .then(() => {
    console.log('\n✅ Test completed');
    process.exit(0);
  })
  .catch((error) => {
    console.error('\n❌ Test failed:', error);
    process.exit(1);
  });

