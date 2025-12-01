import { initDatabase } from '../lib/db';
import { getUserByEmail, verifyPassword } from '../lib/users';

async function test() {
  const dbUrl = process.env.NEON_DATABASE_URL;
  if (!dbUrl) {
    console.error('NEON_DATABASE_URL not set');
    process.exit(1);
  }
  initDatabase(dbUrl);
  
  const email = 'emdarikchandler@gmail.com';
  const password = 'RHtc014581#';
  
  const user = await getUserByEmail(email);
  if (!user) {
    console.error('User not found');
    process.exit(1);
  }
  
  console.log('Testing password verification...');
  const isValid = await verifyPassword(password, user.passwordHash);
  console.log('Password valid:', isValid);
  
  if (!isValid) {
    console.error('Password verification failed!');
    console.log('This means the password hash in the database does not match the provided password.');
    process.exit(1);
  } else {
    console.log('Password verification successful!');
  }
}

test().catch(console.error);

