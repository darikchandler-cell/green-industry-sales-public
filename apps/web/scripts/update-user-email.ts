/**
 * Script to update user email
 * Run: NEON_DATABASE_URL=your-url npx tsx scripts/update-user-email.ts
 */

import { initDatabase, query } from '../lib/db';

async function main() {
  // Initialize database connection
  const dbUrl = process.env.NEON_DATABASE_URL;
  if (!dbUrl) {
    console.error('❌ NEON_DATABASE_URL environment variable is required');
    process.exit(1);
  }
  initDatabase(dbUrl);

  const oldEmail = 'emdarikchandler@gmail.com';
  const newEmail = 'darikchandler@gmail.com';

  try {
    // Check if user with old email exists
    const existingUser = await query<{ id: number; email: string }>(
      'SELECT id, email FROM users WHERE email = $1',
      [oldEmail.toLowerCase()]
    );

    if (!existingUser || existingUser.length === 0) {
      console.error(`❌ User with email ${oldEmail} not found`);
      process.exit(1);
    }

    // Check if new email already exists
    const newEmailExists = await query<{ id: number }>(
      'SELECT id FROM users WHERE email = $1',
      [newEmail.toLowerCase()]
    );

    if (newEmailExists && newEmailExists.length > 0) {
      console.error(`❌ User with email ${newEmail} already exists`);
      process.exit(1);
    }

    // Update the email
    await query(
      'UPDATE users SET email = $1, updated_at = NOW() WHERE email = $2',
      [newEmail.toLowerCase(), oldEmail.toLowerCase()]
    );

    console.log(`✅ User email updated successfully!`);
    console.log(`   Old email: ${oldEmail}`);
    console.log(`   New email: ${newEmail}`);
    console.log(`   User ID: ${existingUser[0].id}`);
  } catch (error) {
    console.error('❌ Error updating user email:', error);
    process.exit(1);
  }
}

main();

