import { initDatabase } from '../lib/db';
import { getUserByEmail } from '../lib/users';

async function test() {
  const dbUrl = process.env.NEON_DATABASE_URL;
  if (!dbUrl) {
    console.error('NEON_DATABASE_URL not set');
    process.exit(1);
  }
  initDatabase(dbUrl);
  
  const user = await getUserByEmail('emdarikchandler@gmail.com');
  console.log('User found:', user ? 'YES' : 'NO');
  if (user) {
    console.log('User ID:', user.id);
    console.log('Email:', user.email);
    console.log('Is Active:', user.isActive);
    console.log('Has password hash:', !!user.passwordHash);
  } else {
    console.log('User not found or not active');
  }
}

test().catch(console.error);

