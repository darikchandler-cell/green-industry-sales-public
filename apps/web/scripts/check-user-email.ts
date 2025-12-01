/**
 * Script to check what email is stored in the database
 * Run: NEON_DATABASE_URL=your-url npx tsx scripts/check-user-email.ts
 */

import { initDatabase, query } from '../lib/db';

async function main() {
  const dbUrl = process.env.NEON_DATABASE_URL;
  if (!dbUrl) {
    console.error('❌ NEON_DATABASE_URL environment variable is required');
    process.exit(1);
  }
  initDatabase(dbUrl);

  try {
    // Check for both possible emails
    const emailsToCheck = [
      'darikchandler@gmail.com',
      'emdarikchandler@gmail.com'
    ];

    console.log('🔍 Checking database for user emails...\n');

    for (const email of emailsToCheck) {
      const users = await query<{ id: number; email: string; is_active: boolean }>(
        'SELECT id, email, is_active FROM users WHERE LOWER(email) = LOWER($1)',
        [email]
      );

      if (users && users.length > 0) {
        console.log(`✅ Found user with email: ${email}`);
        users.forEach(user => {
          console.log(`   - User ID: ${user.id}`);
          console.log(`   - Email: ${user.email}`);
          console.log(`   - Is Active: ${user.is_active}`);
        });
      } else {
        console.log(`❌ No user found with email: ${email}`);
      }
      console.log('');
    }

    // List all users
    const allUsers = await query<{ id: number; email: string; is_active: boolean }>(
      'SELECT id, email, is_active FROM users ORDER BY id'
    );

    if (allUsers && allUsers.length > 0) {
      console.log('📋 All users in database:');
      allUsers.forEach(user => {
        console.log(`   - ID ${user.id}: ${user.email} (${user.is_active ? 'active' : 'inactive'})`);
      });
    } else {
      console.log('⚠️  No users found in database');
    }

  } catch (error) {
    console.error('❌ Error checking user emails:', error);
    process.exit(1);
  }
}

main();

