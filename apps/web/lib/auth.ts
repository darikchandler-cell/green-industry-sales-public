/**
 * NextAuth Configuration
 * 
 * Email/password authentication with database users
 */

import NextAuth from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import { getUserByEmail, getUserById, verifyPassword, updateLastLogin } from './users';
import { initDatabase } from './db';
import { logger } from './logger';

// NextAuth v5 requires AUTH_SECRET for session encryption
const authSecret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
if (!authSecret) {
  throw new Error('AUTH_SECRET or NEXTAUTH_SECRET environment variable is required');
}

// Set AUTH_URL if not already set (for Vercel)
if (!process.env.AUTH_URL && process.env.VERCEL_URL) {
  process.env.AUTH_URL = `https://${process.env.VERCEL_URL}`;
}

export const { handlers, signIn, signOut, auth } = NextAuth({
  secret: authSecret,
  trustHost: true, // Required for Vercel deployments
  basePath: '/api/auth', // Explicit base path
  providers: [
    Credentials({
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        try {
          // Ensure database is initialized
          if (!process.env.NEON_DATABASE_URL) {
            logger.error('NEON_DATABASE_URL not set', undefined, { context: 'auth' });
            return null;
          }
          initDatabase(process.env.NEON_DATABASE_URL);

          if (!credentials?.email || !credentials?.password) {
            logger.warn('Missing credentials', { context: 'auth' });
            return null;
          }

          logger.debug('Attempting to authenticate', { email: credentials.email, context: 'auth' });
          const user = await getUserByEmail(credentials.email as string);
          
          if (!user) {
            logger.warn('User not found', { email: credentials.email, context: 'auth' });
            return null;
          }

          logger.debug('User found, verifying password', { userId: user.id, context: 'auth' });
          const isValid = await verifyPassword(
            credentials.password as string,
            user.passwordHash
          );

          if (!isValid) {
            logger.warn('Password verification failed', { userId: user.id, context: 'auth' });
            return null;
          }

          logger.debug('Password verified, updating last login', { userId: user.id, context: 'auth' });
          // Update last login
          await updateLastLogin(user.id);

          logger.info('Authentication successful', { userId: user.id, email: user.email, context: 'auth' });
          return {
            id: user.id.toString(),
            name: user.name || user.email,
            email: user.email,
          };
        } catch (error) {
          logger.error('Error during authorization', error instanceof Error ? error : undefined, { 
            context: 'auth',
            email: credentials?.email,
          });
          return null;
        }
      },
    }),
  ],
  pages: {
    signIn: '/login',
  },
  session: {
    strategy: 'jwt',
    maxAge: 30 * 24 * 60 * 60, // 30 days
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.email = user.email;
        token.name = user.name;
      } else if (token.id) {
        // Always refresh user data from database to get latest email (look up by ID, not email)
        try {
          if (!process.env.NEON_DATABASE_URL) {
            return token;
          }
          initDatabase(process.env.NEON_DATABASE_URL);
          const userId = parseInt(token.id as string);
          if (!isNaN(userId)) {
            const dbUser = await getUserById(userId);
            if (dbUser) {
              token.email = dbUser.email;
              token.name = dbUser.name || dbUser.email;
            }
          }
        } catch (error) {
          logger.error('Error refreshing user data', error instanceof Error ? error : undefined, { 
            context: 'auth',
            userId: token.id,
          });
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        (session.user as any).id = token.id as string;
        session.user.email = token.email as string;
        session.user.name = token.name as string;
      }
      return session;
    },
  },
});

