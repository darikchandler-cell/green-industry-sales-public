import 'dotenv/config';
import fetch from 'node-fetch';

const SHIPPO_API_KEY = 'REDACTED_SHIPPO_TOKEN';

async function checkTransactionStructure() {
  const url = 'https://api.goshippo.com/transactions/?page=1&results=1';
  const res = await fetch(url, {
    headers: {
      'Authorization': `ShippoToken ${SHIPPO_API_KEY}`,
      'Content-Type': 'application/json',
    },
  });
  
  const data = await res.json() as { results: any[] };
  
  if (data.results && data.results[0]) {
    const tx = data.results[0];
    console.log('\n=== Transaction Structure ===');
    console.log('All fields:', Object.keys(tx).join(', '));
    console.log('\n=== Key Fields ===');
    console.log('Rate:', tx.rate);
    console.log('Commercial Invoice:', tx.commercial_invoice);
    console.log('Total Price:', tx.total_price);
    console.log('Price:', tx.price);
    console.log('Object ID:', tx.object_id);
    console.log('Status:', tx.status);
    console.log('Tracking Number:', tx.tracking_number);
    console.log('Metadata:', tx.metadata);
    console.log('\n=== Full Transaction (first 2000 chars) ===');
    const fullJson = JSON.stringify(tx, null, 2);
    console.log(fullJson.substring(0, 2000));
  }
}

checkTransactionStructure()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('Error:', error);
    process.exit(1);
  });

