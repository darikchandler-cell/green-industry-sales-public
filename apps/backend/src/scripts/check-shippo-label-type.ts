import 'dotenv/config';
import fetch from 'node-fetch';
import { decryptCredentials } from '../utils/encryption.js';
import { query, initDatabase } from '../db.js';
import { loadConfig } from '../config.js';
import { getShippoCredentialForStore } from '../db.js';

async function checkLabelType() {
  const config = loadConfig();
  initDatabase(config.databaseUrl);
  
  // Get Shippo credential
  const credentialId = await getShippoCredentialForStore(2);
  if (!credentialId) {
    console.log('No Shippo credential found');
    process.exit(1);
  }
  
  const credential = await query<{ encrypted_data: string }>(
    `SELECT encrypted_data FROM credentials WHERE id = $1 AND provider_type = 'shippo'`,
    [credentialId]
  );
  
  const decrypted = await decryptCredentials(credential[0].encrypted_data);
  const apiKey = decrypted.apiKey as string;
  
  // Fetch transactions and check for label_type field
  console.log('Fetching transactions from Shippo to check label_type field...\n');
  
  const url = 'https://api.goshippo.com/transactions/?page=1&results=50';
  const response = await fetch(url, {
    headers: {
      'Authorization': `ShippoToken ${apiKey}`,
      'Content-Type': 'application/json',
    },
  });
  
  if (!response.ok) {
    console.log(`Error: ${response.status}`);
    process.exit(1);
  }
  
  const data = await response.json() as { results: any[] };
  const transactions = data.results || [];
  
  console.log(`Fetched ${transactions.length} transactions\n`);
  
  // Check for label_type field
  const withLabelType = transactions.filter(t => 'label_type' in t);
  const returnLabels = transactions.filter(t => t.label_type === 'return' || (t.label_type && t.label_type.toLowerCase().includes('return')));
  
  console.log(`Transactions with label_type field: ${withLabelType.length}`);
  console.log(`Return labels found: ${returnLabels.length}\n`);
  
  if (withLabelType.length > 0) {
    console.log('Sample transactions with label_type:');
    withLabelType.slice(0, 5).forEach((tx, idx) => {
      console.log(`\n${idx + 1}. Transaction ${tx.object_id}:`);
      console.log(`   Label Type: ${tx.label_type}`);
      console.log(`   Status: ${tx.status}`);
      console.log(`   Metadata: ${tx.metadata}`);
      console.log(`   Tracking: ${tx.tracking_number || 'N/A'}`);
    });
  } else {
    console.log('⚠️  No label_type field found in transactions');
    console.log('Checking all available fields in first transaction:');
    if (transactions[0]) {
      console.log('Available fields:', Object.keys(transactions[0]).join(', '));
      console.log('\nFull transaction structure:');
      console.log(JSON.stringify(transactions[0], null, 2).substring(0, 1000));
    }
  }
  
  // Check shipment objects for label_type
  console.log('\nChecking shipment objects for label_type...');
  const shipmentIds = new Set(transactions.map(t => t.shipment || t.parcel).filter(Boolean));
  let foundReturn = false;
  
  for (const shipmentId of Array.from(shipmentIds).slice(0, 5)) {
    try {
      const shipmentUrl = `https://api.goshippo.com/shipments/${shipmentId}/`;
      const shipmentRes = await fetch(shipmentUrl, {
        headers: {
          'Authorization': `ShippoToken ${apiKey}`,
          'Content-Type': 'application/json',
        },
      });
      
      if (shipmentRes.ok) {
        const shipment = await shipmentRes.json();
        if ('label_type' in shipment) {
          console.log(`\nShipment ${shipmentId}:`);
          console.log(`  Label Type: ${shipment.label_type}`);
          if (shipment.label_type === 'return' || shipment.label_type?.toLowerCase().includes('return')) {
            foundReturn = true;
          }
        }
      }
    } catch (error) {
      // Skip errors
    }
  }
  
  // Also check metadata for "return" keyword
  console.log('\nChecking metadata for "return" keyword...');
  const returnInMetadata = transactions.filter(t => {
    const metadata = t.metadata;
    if (typeof metadata === 'string') {
      return metadata.toLowerCase().includes('return');
    }
    return false;
  });
  
  console.log(`Transactions with "return" in metadata: ${returnInMetadata.length}`);
  if (returnInMetadata.length > 0) {
    console.log('\nSample return transactions:');
    returnInMetadata.slice(0, 3).forEach((tx, idx) => {
      console.log(`\n${idx + 1}. Transaction ${tx.object_id}:`);
      console.log(`   Metadata: ${tx.metadata}`);
      console.log(`   Status: ${tx.status}`);
      console.log(`   Tracking: ${tx.tracking_number || 'N/A'}`);
    });
  }
  
  if (!foundReturn && returnInMetadata.length === 0) {
    console.log('\n⚠️  No return labels found. Checking if we need to look at different endpoint...');
  }
  
  process.exit(0);
}

checkLabelType();

