/**
 * Test OpenAI Provider Availability
 */

import { query } from '../lib/db';
import { decryptCredentials } from '../lib/encryption';

async function testOpenAIProvider() {
  console.log('🔍 Testing OpenAI Provider Availability\n');
  console.log('='.repeat(60));
  
  // Check environment variable
  console.log('\n1️⃣ Checking Environment Variable...');
  const envKey = process.env.OPENAI_API_KEY;
  if (envKey) {
    console.log('✅ OPENAI_API_KEY found in environment');
    console.log(`   Key preview: ${envKey.substring(0, 7)}...${envKey.substring(envKey.length - 4)}`);
  } else {
    console.log('❌ OPENAI_API_KEY not found in environment');
  }
  
  // Check database credentials
  console.log('\n2️⃣ Checking Database Credentials...');
  try {
    const credentials = await query<{
      id: number;
      name: string;
      code: string;
      provider_type: string;
      is_active: boolean;
      encrypted_data: string;
    }>(
      `SELECT id, name, code, provider_type, is_active, encrypted_data 
       FROM credentials 
       WHERE provider_type = 'openai' AND is_active = true 
       ORDER BY created_at DESC`,
      []
    );
    
    if (credentials && credentials.length > 0) {
      console.log(`✅ Found ${credentials.length} OpenAI credential(s) in database:`);
      for (const cred of credentials) {
        console.log(`   - ID: ${cred.id}, Name: ${cred.name}, Code: ${cred.code}`);
        
        try {
          const decrypted = await decryptCredentials(cred.encrypted_data);
          const apiKey = decrypted.apiKey as string | undefined;
          if (apiKey) {
            console.log(`   ✅ Credential decrypted successfully`);
            console.log(`   Key preview: ${apiKey.substring(0, 7)}...${apiKey.substring(apiKey.length - 4)}`);
            
            // Test the API
            console.log('\n3️⃣ Testing OpenAI API...');
            try {
              const response = await fetch('https://api.openai.com/v1/models', {
                method: 'GET',
                headers: {
                  'Authorization': `Bearer ${apiKey}`,
                  'Content-Type': 'application/json',
                },
                signal: (() => {
                  const controller = new AbortController();
                  setTimeout(() => controller.abort(), 5000);
                  return controller.signal;
                })(),
              });
              
              if (response.ok) {
                console.log('✅ OpenAI API test successful!');
                console.log(`   Status: ${response.status}`);
              } else {
                const errorData = await response.json().catch(() => ({}));
                console.log(`❌ OpenAI API test failed`);
                console.log(`   Status: ${response.status}`);
                console.log(`   Error: ${JSON.stringify(errorData)}`);
              }
            } catch (apiError) {
              console.log(`❌ OpenAI API test error:`, apiError instanceof Error ? apiError.message : apiError);
            }
          } else {
            console.log(`   ❌ Credential decrypted but apiKey field is missing or empty`);
          }
        } catch (decryptError) {
          console.log(`   ❌ Error decrypting credential:`, decryptError instanceof Error ? decryptError.message : decryptError);
        }
      }
    } else {
      console.log('❌ No OpenAI credentials found in database');
    }
  } catch (dbError) {
    console.log('❌ Error querying database:', dbError instanceof Error ? dbError.message : dbError);
  }
  
  console.log('\n' + '='.repeat(60));
  console.log('\n✅ Test complete!');
}

testOpenAIProvider().catch(console.error);

