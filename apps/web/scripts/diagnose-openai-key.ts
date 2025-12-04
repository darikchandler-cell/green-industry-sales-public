/**
 * Diagnostic Script for OpenAI API Key Issues
 * 
 * This script helps diagnose why OpenAI API keys might be failing even when they appear correct.
 * It checks:
 * - Environment variable
 * - Database credentials
 * - Key format validation
 * - Whitespace issues
 * - Actual API connectivity
 */

import { query } from '../lib/db';
import { decryptCredentials } from '../lib/encryption';

interface KeyDiagnostic {
  source: 'environment' | 'database' | 'none';
  key: string | null;
  trimmed: string | null;
  hasWhitespace: boolean;
  isValidFormat: boolean;
  length: number;
  preview: string;
  errors: string[];
  warnings: string[];
}

async function diagnoseOpenAIKey(): Promise<void> {
  console.log('🔍 OpenAI API Key Diagnostic Tool\n');
  console.log('='.repeat(80));
  
  const diagnostics: KeyDiagnostic = {
    source: 'none',
    key: null,
    trimmed: null,
    hasWhitespace: false,
    isValidFormat: false,
    length: 0,
    preview: 'N/A',
    errors: [],
    warnings: [],
  };

  // Check environment variable
  console.log('\n1️⃣ Checking Environment Variable...');
  const envKey = process.env.OPENAI_API_KEY;
  
  if (envKey) {
    console.log('   ✅ OPENAI_API_KEY found in environment');
    diagnostics.source = 'environment';
    diagnostics.key = envKey;
    
    // Trim and remove quotes
    let trimmed = envKey.trim();
    const hadQuotes = (trimmed.startsWith('"') && trimmed.endsWith('"')) || 
                      (trimmed.startsWith("'") && trimmed.endsWith("'"));
    if (hadQuotes) {
      trimmed = trimmed.slice(1, -1).trim();
      console.log('   ⚠️  Key has surrounding quotes (will be removed automatically)');
    }
    
    diagnostics.trimmed = trimmed;
    diagnostics.hasWhitespace = envKey !== envKey.trim() || hadQuotes;
    diagnostics.length = envKey.length;
    
    if (diagnostics.hasWhitespace) {
      diagnostics.warnings.push(`Key has whitespace (original: ${envKey.length} chars, trimmed: ${diagnostics.trimmed.length} chars)`);
      console.log(`   ⚠️  Key has whitespace! Original length: ${envKey.length}, Trimmed length: ${diagnostics.trimmed.length}`);
    }
    
    if (diagnostics.trimmed) {
      diagnostics.preview = diagnostics.trimmed.length > 11 
        ? `${diagnostics.trimmed.substring(0, 7)}...${diagnostics.trimmed.substring(diagnostics.trimmed.length - 4)}`
        : '***';
      console.log(`   Preview: ${diagnostics.preview}`);
      console.log(`   Length: ${diagnostics.trimmed.length} characters`);
      
      // Validate format
      if (!diagnostics.trimmed.startsWith('sk-')) {
        diagnostics.errors.push('Key does not start with "sk-" (invalid format)');
        console.log('   ❌ Invalid format: Key does not start with "sk-"');
      } else {
        diagnostics.isValidFormat = true;
        console.log('   ✅ Format valid: Key starts with "sk-"');
      }
      
      if (diagnostics.trimmed.length < 20) {
        diagnostics.errors.push(`Key is too short (${diagnostics.trimmed.length} chars, expected 50+)`);
        console.log(`   ❌ Key is too short: ${diagnostics.trimmed.length} chars (expected 50+)`);
      } else if (diagnostics.trimmed.length < 50) {
        diagnostics.warnings.push(`Key is shorter than expected (${diagnostics.trimmed.length} chars, typically 50+)`);
        console.log(`   ⚠️  Key is shorter than typical: ${diagnostics.trimmed.length} chars (typically 50+)`);
      }
    }
  } else {
    console.log('   ❌ OPENAI_API_KEY not found in environment');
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
      console.log(`   ✅ Found ${credentials.length} OpenAI credential(s) in database`);
      
      for (const cred of credentials) {
        console.log(`   - ID: ${cred.id}, Name: ${cred.name}, Code: ${cred.code}`);
        
        try {
          const decrypted = await decryptCredentials(cred.encrypted_data);
          const dbKey = decrypted.apiKey as string | undefined;
          
          if (dbKey) {
            console.log('   ✅ Credential decrypted successfully');
            
            // If we don't have a key from env, use this one
            if (diagnostics.source === 'none') {
              diagnostics.source = 'database';
              diagnostics.key = dbKey;
              diagnostics.trimmed = dbKey.trim();
              diagnostics.hasWhitespace = dbKey !== dbKey.trim();
              diagnostics.length = dbKey.length;
              
              if (diagnostics.hasWhitespace) {
                diagnostics.warnings.push(`Key has whitespace (original: ${dbKey.length} chars, trimmed: ${diagnostics.trimmed.length} chars)`);
                console.log(`   ⚠️  Key has whitespace! Original length: ${dbKey.length}, Trimmed length: ${diagnostics.trimmed.length}`);
              }
              
              if (diagnostics.trimmed) {
                diagnostics.preview = diagnostics.trimmed.length > 11 
                  ? `${diagnostics.trimmed.substring(0, 7)}...${diagnostics.trimmed.substring(diagnostics.trimmed.length - 4)}`
                  : '***';
                console.log(`   Preview: ${diagnostics.preview}`);
                console.log(`   Length: ${diagnostics.trimmed.length} characters`);
                
                // Validate format
                if (!diagnostics.trimmed.startsWith('sk-')) {
                  diagnostics.errors.push('Key does not start with "sk-" (invalid format)');
                  console.log('   ❌ Invalid format: Key does not start with "sk-"');
                } else {
                  diagnostics.isValidFormat = true;
                  console.log('   ✅ Format valid: Key starts with "sk-"');
                }
                
                if (diagnostics.trimmed.length < 20) {
                  diagnostics.errors.push(`Key is too short (${diagnostics.trimmed.length} chars, expected 50+)`);
                  console.log(`   ❌ Key is too short: ${diagnostics.trimmed.length} chars (expected 50+)`);
                } else if (diagnostics.trimmed.length < 50) {
                  diagnostics.warnings.push(`Key is shorter than expected (${diagnostics.trimmed.length} chars, typically 50+)`);
                  console.log(`   ⚠️  Key is shorter than typical: ${diagnostics.trimmed.length} chars (typically 50+)`);
                }
              }
            } else {
              // Compare with env key
              const dbTrimmed = dbKey.trim();
              const envTrimmed = diagnostics.trimmed || '';
              if (dbTrimmed !== envTrimmed) {
                console.log('   ⚠️  Database key differs from environment key');
              } else {
                console.log('   ✅ Database key matches environment key');
              }
            }
          } else {
            console.log('   ❌ Credential decrypted but apiKey field is missing or empty');
            if (diagnostics.source === 'none') {
              diagnostics.errors.push('Database credential found but apiKey field is missing or empty');
            }
          }
        } catch (decryptError) {
          console.log(`   ❌ Error decrypting credential:`, decryptError instanceof Error ? decryptError.message : decryptError);
          if (diagnostics.source === 'none') {
            diagnostics.errors.push(`Failed to decrypt credential: ${decryptError instanceof Error ? decryptError.message : 'Unknown error'}`);
          }
        }
      }
    } else {
      console.log('   ❌ No OpenAI credentials found in database');
      if (diagnostics.source === 'none') {
        diagnostics.errors.push('No OpenAI credentials found in environment or database');
      }
    }
  } catch (dbError) {
    console.log('   ❌ Error querying database:', dbError instanceof Error ? dbError.message : dbError);
    if (diagnostics.source === 'none') {
      diagnostics.errors.push(`Database query failed: ${dbError instanceof Error ? dbError.message : 'Unknown error'}`);
    }
  }

  // Test API connectivity
  console.log('\n3️⃣ Testing OpenAI API Connectivity...');
  
  if (!diagnostics.trimmed || diagnostics.errors.length > 0) {
    console.log('   ⏭️  Skipping API test due to key issues above');
  } else {
    const testKey = diagnostics.trimmed;
    console.log(`   Testing with key from ${diagnostics.source}...`);
    console.log(`   Preview: ${diagnostics.preview}`);
    
    try {
      const response = await fetch('https://api.openai.com/v1/models', {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${testKey}`,
          'Content-Type': 'application/json',
        },
        signal: (() => {
          const controller = new AbortController();
          setTimeout(() => controller.abort(), 10000);
          return controller.signal;
        })(),
      });
      
      if (response.ok) {
        console.log('   ✅ OpenAI API test successful!');
        console.log(`   Status: ${response.status}`);
        const data = await response.json().catch(() => null);
        if (data && Array.isArray(data.data)) {
          console.log(`   Available models: ${data.data.length}`);
        }
      } else {
        const errorData = await response.json().catch(() => ({}));
        const errorMessage = errorData.error?.message || errorData.message || response.statusText;
        
        if (response.status === 401) {
          console.log('   ❌ OpenAI API returned 401 Unauthorized');
          console.log(`   Error: ${errorMessage}`);
          diagnostics.errors.push(`API returned 401 Unauthorized: ${errorMessage}`);
          console.log('\n   💡 Possible causes:');
          console.log('      - Key is incorrect or has been revoked');
          console.log('      - Key has expired');
          console.log('      - Key belongs to a different OpenAI account');
          console.log('      - Key has leading/trailing whitespace (should be trimmed)');
        } else {
          console.log(`   ❌ OpenAI API test failed`);
          console.log(`   Status: ${response.status}`);
          console.log(`   Error: ${errorMessage}`);
          diagnostics.errors.push(`API returned ${response.status}: ${errorMessage}`);
        }
      }
    } catch (apiError) {
      if (apiError instanceof Error && apiError.name === 'AbortError') {
        console.log('   ❌ API request timed out (10s)');
        diagnostics.errors.push('API request timed out');
      } else {
        console.log(`   ❌ API test error:`, apiError instanceof Error ? apiError.message : apiError);
        diagnostics.errors.push(`API test failed: ${apiError instanceof Error ? apiError.message : 'Unknown error'}`);
      }
    }
  }

  // Summary
  console.log('\n' + '='.repeat(80));
  console.log('\n📊 Diagnostic Summary\n');
  
  console.log(`Key Source: ${diagnostics.source === 'none' ? '❌ Not found' : `✅ ${diagnostics.source}`}`);
  console.log(`Key Preview: ${diagnostics.preview}`);
  console.log(`Key Length: ${diagnostics.length} characters`);
  console.log(`Has Whitespace: ${diagnostics.hasWhitespace ? '⚠️  Yes (will be trimmed automatically)' : '✅ No'}`);
  console.log(`Format Valid: ${diagnostics.isValidFormat ? '✅ Yes' : '❌ No'}`);
  
  if (diagnostics.warnings.length > 0) {
    console.log('\n⚠️  Warnings:');
    diagnostics.warnings.forEach(warning => console.log(`   - ${warning}`));
  }
  
  if (diagnostics.errors.length > 0) {
    console.log('\n❌ Errors:');
    diagnostics.errors.forEach(error => console.log(`   - ${error}`));
    console.log('\n💡 Recommendations:');
    if (diagnostics.hasWhitespace) {
      console.log('   - Remove leading/trailing whitespace from your API key');
    }
    if (!diagnostics.isValidFormat) {
      console.log('   - Verify the key starts with "sk-" and is a valid OpenAI API key');
    }
    if (diagnostics.errors.some(e => e.includes('401'))) {
      console.log('   - Check if the key is correct at https://platform.openai.com/api-keys');
      console.log('   - Verify the key has not expired or been revoked');
      console.log('   - Ensure you are using the correct key for your OpenAI account');
    }
  } else if (diagnostics.warnings.length === 0) {
    console.log('\n✅ No issues detected! OpenAI should be working correctly.');
  }
  
  console.log('\n' + '='.repeat(80));
}

diagnoseOpenAIKey().catch(console.error);

