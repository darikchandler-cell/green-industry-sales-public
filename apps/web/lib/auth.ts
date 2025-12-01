/**
 * NextAuth Configuration
 * 
 * Email/password authentication with database users
 */

import NextAuth from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import { getUserByEmail, getUserById, verifyPassword, updateLastLogin } from './users';
import { initDatabase } from './db';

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
            console.error('[Auth] NEON_DATABASE_URL not set');
            return null;
          }
          initDatabase(process.env.NEON_DATABASE_URL);

          if (!credentials?.email || !credentials?.password) {
            console.log('[Auth] Missing credentials');
            return null;
          }

          console.log('[Auth] Attempting to authenticate:', credentials.email);
          const user = await getUserByEmail(credentials.email as string);
          
          if (!user) {
            console.log('[Auth] User not found:', credentials.email);
            return null;
          }

          console.log('[Auth] User found, verifying password...');
          const isValid = await verifyPassword(
            credentials.password as string,
            user.passwordHash
          );

          if (!isValid) {
            console.log('[Auth] Password verification failed');
            return null;
          }

          console.log('[Auth] Password verified, updating last login...');
          // Update last login
          await updateLastLogin(user.id);

          console.log('[Auth] Authentication successful for:', user.email);
          return {
            id: user.id.toString(),
            name: user.name || user.email,
            email: user.email,
          };
        } catch (error) {
          console.error('[Auth] Error during authorization:', error);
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
          console.error('[Auth] Error refreshing user data:', error);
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

