
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';

const envPath = path.resolve(process.cwd(), '.env.local');

if (fs.existsSync(envPath)) {
  console.log(`Reading .env.local from ${envPath}`);
  const fileContent = fs.readFileSync(envPath, 'utf8');
  
  // Parse manually to handle duplicates (dotenv.parse takes last occurrence, but we want to be clean)
  // We'll just use dotenv.parse to get the effective values
  const config = dotenv.parse(fileContent);
  
  // Check if we have the required keys
  const requiredKeys = [
    'NEON_DATABASE_URL',
    'NEXTAUTH_SECRET',
    'NEXTAUTH_URL',
    'NEXT_PUBLIC_API_BASE_URL',
    'CREDENTIALS_ENCRYPTION_KEY',
    'GOOGLE_CLIENT_ID',
    'GOOGLE_CLIENT_SECRET',
    'GOOGLE_ADS_CLIENT_ID',
    'GOOGLE_ADS_CLIENT_SECRET',
    'GOOGLE_ADS_DEVELOPER_TOKEN' // This was missing
  ];
  
  let newContent = '';
  const keysWritten = new Set();
  
  // Reconstruct content with comments preserved? Hard to do perfectly.
  // We'll just regenerate the file with the values we found, plus comments for sections.
  
  newContent += '# Database\n';
  if (config.NEON_DATABASE_URL) newContent += `NEON_DATABASE_URL=${config.NEON_DATABASE_URL}\n`;
  
  newContent += '\n# NextAuth Configuration\n';
  if (config.NEXTAUTH_SECRET) newContent += `NEXTAUTH_SECRET=${config.NEXTAUTH_SECRET}\n`;
  if (config.NEXTAUTH_URL) newContent += `NEXTAUTH_URL=${config.NEXTAUTH_URL}\n`;
  
  newContent += '\n# API Configuration\n';
  if (config.NEXT_PUBLIC_API_BASE_URL) newContent += `NEXT_PUBLIC_API_BASE_URL=${config.NEXT_PUBLIC_API_BASE_URL}\n`;
  
  newContent += '\n# Encryption Key\n';
  if (config.CREDENTIALS_ENCRYPTION_KEY) newContent += `CREDENTIALS_ENCRYPTION_KEY=${config.CREDENTIALS_ENCRYPTION_KEY}\n`;
  
  newContent += '\n# Google OAuth (Sign-in and Ads)\n';
  if (config.GOOGLE_CLIENT_ID) newContent += `GOOGLE_CLIENT_ID=${config.GOOGLE_CLIENT_ID}\n`;
  if (config.GOOGLE_CLIENT_SECRET) newContent += `GOOGLE_CLIENT_SECRET=${config.GOOGLE_CLIENT_SECRET}\n`;
  
  newContent += '\n# Google Ads Specific\n';
  // Use same as Google Client if missing
  const adsClientId = config.GOOGLE_ADS_CLIENT_ID || config.GOOGLE_CLIENT_ID;
  const adsClientSecret = config.GOOGLE_ADS_CLIENT_SECRET || config.GOOGLE_CLIENT_SECRET;
  
  if (adsClientId) newContent += `GOOGLE_ADS_CLIENT_ID=${adsClientId}\n`;
  if (adsClientSecret) newContent += `GOOGLE_ADS_CLIENT_SECRET=${adsClientSecret}\n`;
  
  // Add developer token if missing (placeholder)
  if (config.GOOGLE_ADS_DEVELOPER_TOKEN) {
    newContent += `GOOGLE_ADS_DEVELOPER_TOKEN=${config.GOOGLE_ADS_DEVELOPER_TOKEN}\n`;
  } else {
    newContent += `GOOGLE_ADS_DEVELOPER_TOKEN=INSERT_YOUR_DEVELOPER_TOKEN_HERE\n`;
    console.log('⚠️  Added placeholder for GOOGLE_ADS_DEVELOPER_TOKEN');
  }
  
  fs.writeFileSync(envPath, newContent);
  console.log('✅ Cleaned up .env.local and removed duplicates.');
  
} else {
  console.error('.env.local not found!');
}

