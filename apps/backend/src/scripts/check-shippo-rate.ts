import 'dotenv/config';
import fetch from 'node-fetch';

const SHIPPO_API_KEY = 'REDACTED_SHIPPO_TOKEN';

async function checkRate() {
  // First get a transaction
  const txUrl = 'https://api.goshippo.com/transactions/?page=1&results=1';
  const txRes = await fetch(txUrl, {
    headers: {
      'Authorization': `ShippoToken ${SHIPPO_API_KEY}`,
      'Content-Type': 'application/json',
    },
  });
  
  const txData = await txRes.json() as { results: any[] };
  
  if (txData.results && txData.results[0]) {
    const tx = txData.results[0];
    const rateId = tx.rate;
    
    console.log('Transaction rate ID:', rateId);
    
    // Fetch the rate object
    const rateUrl = `https://api.goshippo.com/rates/${rateId}/`;
    const rateRes = await fetch(rateUrl, {
      headers: {
        'Authorization': `ShippoToken ${SHIPPO_API_KEY}`,
        'Content-Type': 'application/json',
      },
    });
    
    const rateData = await rateRes.json();
    console.log('\n=== Rate Object ===');
    console.log(JSON.stringify(rateData, null, 2));
  }
}

checkRate()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('Error:', error);
    process.exit(1);
  });

