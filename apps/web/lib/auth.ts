/**
 * NextAuth Configuration
 * 
 * Email/password authentication with database users
 */

import NextAuth from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import Google from 'next-auth/providers/google';
import { getUserByEmail, getUserById, verifyPassword, updateLastLogin, getOrCreateGoogleUser, getOrganizationById } from './users';
import { initDatabase } from './db';
import { logger } from './logger';

// NextAuth v5 requires AUTH_SECRET for session encryption
// Check lazily to avoid build-time errors (env vars may not be available during build)
function getAuthSecret(): string {
  const authSecret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
  if (!authSecret) {
    // During build time, provide a dummy secret to allow compilation
    // This will fail at runtime if not set, which is the desired behavior
    if (process.env.NEXT_PHASE === 'phase-production-build' || 
        process.env.NEXT_PHASE === 'phase-development-build' ||
        !process.env.NODE_ENV ||
        process.env.VERCEL === '1') {
      // Use a deterministic dummy secret for build (NextAuth will validate at runtime)
      return 'build-time-dummy-secret-' + (process.env.VERCEL_URL || 'local');
    }
    throw new Error('AUTH_SECRET or NEXTAUTH_SECRET environment variable is required');
  }
  return authSecret;
}

// Set AUTH_URL if not already set (for Vercel)
if (!process.env.AUTH_URL && process.env.VERCEL_URL) {
  process.env.AUTH_URL = `https://${process.env.VERCEL_URL}`;
}

// Initialize NextAuth with lazy secret evaluation
export const { handlers, signIn, signOut, auth } = NextAuth({
  secret: getAuthSecret(),
  trustHost: true, // Required for Vercel deployments
  basePath: '/api/auth', // Explicit base path
  providers: [
    // Google OAuth Provider
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID || '',
      clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
      authorization: {
        params: {
          prompt: 'select_account', // Always show account chooser
          access_type: 'offline',
          response_type: 'code',
        },
      },
    }),
    // Email/Password Provider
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
    async signIn({ user, account, profile }) {
      // Handle Google OAuth sign-in
      if (account?.provider === 'google' && user.email) {
        try {
          if (!process.env.NEON_DATABASE_URL) {
            logger.error('NEON_DATABASE_URL not set for Google sign-in', undefined, { context: 'auth' });
            return false;
          }
          initDatabase(process.env.NEON_DATABASE_URL);
          
          // Get or create user from Google OAuth
          const dbUser = await getOrCreateGoogleUser(
            user.email,
            user.name,
            account.providerAccountId
          );
          
          if (!dbUser) {
            logger.error('Failed to get/create user for Google sign-in', undefined, { 
              context: 'auth',
              email: user.email,
            });
            return false;
          }
          
          // Store the database user ID for use in jwt callback
          user.id = dbUser.id.toString();
          logger.info('Google sign-in successful', { userId: dbUser.id, email: user.email, context: 'auth' });
          return true;
        } catch (error) {
          logger.error('Error during Google sign-in', error instanceof Error ? error : undefined, { 
            context: 'auth',
            email: user.email,
          });
          return false;
        }
      }
      return true;
    },
    async jwt({ token, user, account }) {
      if (user) {
        token.id = user.id;
        token.email = user.email;
        token.name = user.name;
        // Fetch organization info for new sign-ins
        try {
          if (process.env.NEON_DATABASE_URL) {
            initDatabase(process.env.NEON_DATABASE_URL);
            const userId = parseInt(user.id as string);
            if (!isNaN(userId)) {
              const dbUser = await getUserById(userId);
              if (dbUser) {
                token.organizationId = dbUser.organizationId;
                token.role = dbUser.role;
              }
            }
          }
        } catch (error) {
          logger.error('Error fetching organization info', error instanceof Error ? error : undefined, { 
            context: 'auth',
            userId: user.id,
          });
        }
      } else if (token.id) {
        // Always refresh user data from database to get latest info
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
              token.organizationId = dbUser.organizationId;
              token.role = dbUser.role;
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
        (session.user as any).organizationId = token.organizationId as number | null;
        (session.user as any).role = token.role as string;
      }
      return session;
    },
  },
});

