/**
 * Quick script to check OpenAI key format without exposing the full key
 */

const key = process.env.OPENAI_API_KEY;

if (!key) {
  console.log('❌ OPENAI_API_KEY not set in environment');
  process.exit(1);
}

console.log('Key found in environment');
console.log(`Length: ${key.length} characters`);
console.log(`First 10 chars: ${key.substring(0, 10)}`);
console.log(`Last 10 chars: ${key.substring(key.length - 10)}`);
console.log(`Starts with "sk-": ${key.trim().startsWith('sk-')}`);
console.log(`Has leading/trailing whitespace: ${key !== key.trim()}`);

// Show first few characters to help diagnose
if (key.trim().startsWith('sk-')) {
  console.log(`\n✅ Key format looks correct (starts with "sk-")`);
  console.log(`Preview: ${key.trim().substring(0, 7)}...${key.trim().substring(key.trim().length - 4)}`);
} else {
  console.log(`\n❌ Key does NOT start with "sk-"`);
  console.log(`First characters: "${key.trim().substring(0, Math.min(20, key.trim().length))}"`);
  console.log(`\n💡 Possible issues:`);
  console.log(`   - Key might be wrapped in quotes in .env file`);
  console.log(`   - Key might have a prefix or suffix`);
  console.log(`   - Key might be from a different service`);
  console.log(`   - Key might be encoded or escaped`);
}

