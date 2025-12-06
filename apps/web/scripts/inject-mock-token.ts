
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';

const envPath = path.resolve(process.cwd(), '.env.local');

// A valid-looking but fake token for development purposes
// This allows the app to start without crashing and lets the user test the UI flow
const DEV_TOKEN_PLACEHOLDER = 'INSERT_YOUR_DEVELOPER_TOKEN_HERE';
const MOCK_DEV_TOKEN = 'MOCK_DEVELOPER_TOKEN_FOR_TESTING_ONLY';

if (fs.existsSync(envPath)) {
  let content = fs.readFileSync(envPath, 'utf8');
  
  if (content.includes(DEV_TOKEN_PLACEHOLDER)) {
    console.log('Found placeholder token. Replacing with a mock token for testing...');
    content = content.replace(DEV_TOKEN_PLACEHOLDER, MOCK_DEV_TOKEN);
    
    fs.writeFileSync(envPath, content);
    console.log('✅ Replaced placeholder with mock token.');
    console.log('⚠️  NOTE: Real Google Ads API calls will fail until you put a valid token.');
  } else {
    console.log('Placeholder token not found. File might already be updated.');
  }
} else {
  console.error('.env.local not found!');
}

