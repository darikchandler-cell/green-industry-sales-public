/**
 * User Management
 * 
 * Handles user creation and authentication
 */

import { query, queryOne } from './db';
import bcrypt from 'bcryptjs';

export interface User {
  id: number;
  email: string;
  passwordHash: string;
  name: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  lastLoginAt: Date | null;
}

export async function createUser(
  email: string,
  password: string,
  name?: string
): Promise<number> {
  // Check if user already exists
  const existing = await queryOne<{ id: number }>(
    'SELECT id FROM users WHERE email = $1',
    [email.toLowerCase()]
  );

  if (existing) {
    throw new Error('User already exists');
  }

  // Hash password
  const passwordHash = await bcrypt.hash(password, 10);

  // Create user
  const result = await query<{ id: number }>(
    `INSERT INTO users (email, password_hash, name)
     VALUES ($1, $2, $3)
     RETURNING id`,
    [email.toLowerCase(), passwordHash, name || null]
  );

  if (!result[0]) {
    throw new Error('Failed to create user');
  }

  return result[0].id;
}

export async function getUserByEmail(email: string): Promise<User | null> {
  return queryOne<User>(
    `SELECT
      id, email, password_hash as "passwordHash", name,
      is_active as "isActive", created_at as "createdAt",
      updated_at as "updatedAt", last_login_at as "lastLoginAt"
    FROM users
    WHERE email = $1 AND is_active = TRUE`,
    [email.toLowerCase()]
  );
}

export async function getUserById(id: number): Promise<User | null> {
  return queryOne<User>(
    `SELECT
      id, email, password_hash as "passwordHash", name,
      is_active as "isActive", created_at as "createdAt",
      updated_at as "updatedAt", last_login_at as "lastLoginAt"
    FROM users
    WHERE id = $1 AND is_active = TRUE`,
    [id]
  );
}

export async function verifyPassword(
  password: string,
  passwordHash: string
): Promise<boolean> {
  return bcrypt.compare(password, passwordHash);
}

export async function updateLastLogin(userId: number): Promise<void> {
  await query(
    'UPDATE users SET last_login_at = NOW() WHERE id = $1',
    [userId]
  );
}

/**
 * Get or create user from Google OAuth
 * If user exists by email, returns existing user
 * If not, creates new user (for allowed domains/emails)
 */
export async function getOrCreateGoogleUser(
  email: string,
  name?: string | null,
  googleId?: string
): Promise<User | null> {
  const normalizedEmail = email.toLowerCase();
  
  // Check if user already exists
  let user = await queryOne<User>(
    `SELECT
      id, email, password_hash as "passwordHash", name,
      is_active as "isActive", created_at as "createdAt",
      updated_at as "updatedAt", last_login_at as "lastLoginAt"
    FROM users
    WHERE email = $1`,
    [normalizedEmail]
  );
  
  if (user) {
    // Update last login
    await updateLastLogin(user.id);
    return user;
  }
  
  // Auto-create user for Google OAuth
  // Using a random password hash since they'll use Google to sign in
  const randomPassword = crypto.randomUUID() + crypto.randomUUID();
  const passwordHash = await bcrypt.hash(randomPassword, 10);
  
  const result = await query<{ id: number }>(
    `INSERT INTO users (email, password_hash, name)
     VALUES ($1, $2, $3)
     RETURNING id`,
    [normalizedEmail, passwordHash, name || normalizedEmail]
  );
  
  if (!result[0]) {
    return null;
  }
  
  // Return the newly created user
  return queryOne<User>(
    `SELECT
      id, email, password_hash as "passwordHash", name,
      is_active as "isActive", created_at as "createdAt",
      updated_at as "updatedAt", last_login_at as "lastLoginAt"
    FROM users
    WHERE id = $1`,
    [result[0].id]
  );
}

