
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';

const envPath = path.resolve(process.cwd(), '.env.local');

if (fs.existsSync(envPath)) {
  const content = fs.readFileSync(envPath, 'utf8');
  const config = dotenv.parse(content);
  
  const needed = [];
  
  if (content.includes('MOCK_DEVELOPER_TOKEN_FOR_TESTING_ONLY') || !config.GOOGLE_ADS_DEVELOPER_TOKEN) {
    needed.push('GOOGLE_ADS_DEVELOPER_TOKEN');
  }
  
  // Check for other potential placeholders
  if (config.GOOGLE_CLIENT_ID && config.GOOGLE_CLIENT_ID.includes('your-client-id')) needed.push('GOOGLE_CLIENT_ID');
  if (config.GOOGLE_CLIENT_SECRET && config.GOOGLE_CLIENT_SECRET.includes('your-client-secret')) needed.push('GOOGLE_CLIENT_SECRET');
  
  if (needed.length > 0) {
    console.log('MISSING_VALUES:' + needed.join(','));
  } else {
    console.log('ALL_GOOD');
  }
} else {
  console.log('NO_FILE');
}

