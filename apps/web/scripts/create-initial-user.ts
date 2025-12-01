/**
 * Script to create initial user account
 * Run: NEON_DATABASE_URL=your-url npx tsx scripts/create-initial-user.ts
 */

import { initDatabase } from '../lib/db';
import { createUser } from '../lib/users';

async function main() {
  // Initialize database connection
  const dbUrl = process.env.NEON_DATABASE_URL;
  if (!dbUrl) {
    console.error('❌ NEON_DATABASE_URL environment variable is required');
    process.exit(1);
  }
  initDatabase(dbUrl);

  const email = 'emdarikchandler@gmail.com';
  const password = 'RHtc014581#';
  const name = 'Admin User';

  try {
    const userId = await createUser(email, password, name);
    console.log(`✅ User created successfully!`);
    console.log(`   ID: ${userId}`);
    console.log(`   Email: ${email}`);
    console.log(`\nYou can now log in with these credentials.`);
  } catch (error) {
    if (error instanceof Error && error.message === 'User already exists') {
      console.log(`ℹ️  User ${email} already exists.`);
    } else {
      console.error('❌ Error creating user:', error);
      process.exit(1);
    }
  }
}

main();

