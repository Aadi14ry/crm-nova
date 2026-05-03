import type { NextAuthOptions } from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import { normalizeRole } from '@/lib/auth/policy';
import { authenticateUser, getUserForSession } from '@/lib/users/auth';

export const authOptions: NextAuthOptions = {
  providers: [
    Credentials({
      name: 'Credentials',
      credentials: {
        email: { label: 'Email or Username', type: 'text', placeholder: 'email@example.com or username' },
        password: { label: 'Password', type: 'password' },
        remember: { label: 'Remember Me', type: 'text' },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) {
          return null;
        }

        const authResult = await authenticateUser(
          credentials.email as string,
          credentials.password as string
        );

        const user = authResult.user;

        if (!user) {
          if (authResult.reason === 'query_error') {
            throw new Error('AuthServiceError');
          }

          return null;
        }

        return {
          id: user.id,
          email: user.email,
          name: user.fullName,
          username: user.username,
          position: user.position,
          profileImage: user.profileImage,
          role: user.role,
          permissions: user.permissions,
          rememberMe: credentials.remember === 'true',
        };
      },
    }),
  ],
  pages: {
    signIn: '/login',
    error: '/login',
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        const rememberMe = Boolean((user as any).rememberMe);
        const sessionDurationSeconds = rememberMe ? 30 * 24 * 60 * 60 : 8 * 60 * 60;
        token.id = user.id;
        token.username = (user as any).username;
        token.position = (user as any).position;
        token.profileImage = (user as any).profileImage;
        token.role = normalizeRole((user as any).role);
        token.permissions = (user as any).permissions;
        token.rememberMe = rememberMe;
        token.sessionExpiresAt = new Date(Date.now() + sessionDurationSeconds * 1000).toISOString();
      } else if (token.id) {
        // Refresh user data on each request
        const freshUser = await getUserForSession(token.id as string);
        if (freshUser) {
          token.username = freshUser.username;
          token.position = freshUser.position;
          token.profileImage = freshUser.profileImage;
          token.role = normalizeRole(freshUser.role);
          token.permissions = freshUser.permissions;
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.username = token.username as string;
        session.user.position = token.position as string | undefined;
        session.user.profileImage = token.profileImage as string | undefined;
        session.user.role = normalizeRole(token.role);
        session.user.permissions = (token.permissions as Array<{ name: string; checked: boolean }> | undefined) ?? [];
      }
      session.sessionExpiresAt = token.sessionExpiresAt as string | undefined;
      session.rememberMe = Boolean(token.rememberMe);
      return session;
    },
  },
  session: {
    strategy: 'jwt',
    maxAge: 30 * 24 * 60 * 60,
  },
  jwt: {
    maxAge: 30 * 24 * 60 * 60,
  },
  secret: process.env.SESSION_SECRET || process.env.NEXTAUTH_SECRET,
};
