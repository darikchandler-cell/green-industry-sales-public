
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';

// Load .env.local
const envPath = path.resolve(process.cwd(), '.env.local');
if (fs.existsSync(envPath)) {
  console.log(`Loading .env.local from ${envPath}`);
  const envConfig = dotenv.parse(fs.readFileSync(envPath));
  for (const k in envConfig) {
    process.env[k] = envConfig[k];
  }
} else {
  console.log('.env.local file not found');
}

console.log('--- Environment Variable Check ---');
console.log('NEXTAUTH_URL:', process.env.NEXTAUTH_URL);
console.log('NEXTAUTH_SECRET:', process.env.NEXTAUTH_SECRET ? '(present)' : '(missing)');
console.log('GOOGLE_CLIENT_ID:', process.env.GOOGLE_CLIENT_ID);
console.log('GOOGLE_CLIENT_SECRET:', process.env.GOOGLE_CLIENT_SECRET ? '(present)' : '(missing)');
console.log('GOOGLE_ADS_CLIENT_ID:', process.env.GOOGLE_ADS_CLIENT_ID);
console.log('GOOGLE_ADS_CLIENT_SECRET:', process.env.GOOGLE_ADS_CLIENT_SECRET ? '(present)' : '(missing)');
console.log('GOOGLE_ADS_DEVELOPER_TOKEN:', process.env.GOOGLE_ADS_DEVELOPER_TOKEN ? '(present)' : '(missing)');
console.log('NEON_DATABASE_URL:', process.env.NEON_DATABASE_URL ? '(present)' : '(missing)');

// Check for potential issues
const issues = [];

if (!process.env.NEXTAUTH_URL) issues.push('NEXTAUTH_URL is missing');
if (!process.env.NEXTAUTH_SECRET) issues.push('NEXTAUTH_SECRET is missing');
if (!process.env.GOOGLE_CLIENT_ID) issues.push('GOOGLE_CLIENT_ID is missing');
if (!process.env.GOOGLE_CLIENT_SECRET) issues.push('GOOGLE_CLIENT_SECRET is missing');
if (!process.env.NEON_DATABASE_URL) issues.push('NEON_DATABASE_URL is missing');

if (process.env.NEXTAUTH_URL && !process.env.NEXTAUTH_URL.includes('localhost:3003')) {
  issues.push(`NEXTAUTH_URL (${process.env.NEXTAUTH_URL}) might be incorrect (expected localhost:3003)`);
}

if (issues.length > 0) {
  console.log('\n❌ Found issues:');
  issues.forEach(i => console.log(`- ${i}`));
} else {
  console.log('\n✅ All required environment variables appear to be present.');
}

