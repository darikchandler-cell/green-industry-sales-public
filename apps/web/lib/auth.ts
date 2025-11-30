/**
 * NextAuth Configuration
 * 
 * Simple credentials-based authentication using API_AUTH_TOKEN
 */

import NextAuth from 'next-auth';
import Credentials from 'next-auth/providers/credentials';

export const { handlers, signIn, signOut, auth } = NextAuth({
  providers: [
    Credentials({
      credentials: {
        token: { label: 'Token', type: 'password' },
      },
      async authorize(credentials) {
        const token = credentials?.token as string;
        const expectedToken = process.env.API_AUTH_TOKEN;

        if (!expectedToken) {
          throw new Error('API_AUTH_TOKEN not configured');
        }

        if (token === expectedToken) {
          return {
            id: '1',
            name: 'Admin',
            email: 'admin@example.com',
          };
        }

        return null;
      },
    }),
  ],
  pages: {
    signIn: '/login',
  },
  session: {
    strategy: 'jwt',
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        (session.user as any).id = token.id as string;
      }
      return session;
    },
  },
});

