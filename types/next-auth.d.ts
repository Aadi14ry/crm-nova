import 'next-auth';
import 'next-auth/jwt';

declare module 'next-auth' {
  interface Session {
    user: {
      id: string;
      name?: string | null;
      email?: string | null;
      image?: string | null;
      username: string;
      position?: string;
      profileImage?: string;
      role: 'admin' | 'staff';
      permissions: Array<{ name: string; checked: boolean }>;
    };
    sessionExpiresAt?: string;
    rememberMe?: boolean;
  }

  interface User {
    id: string;
    username: string;
    position?: string;
    profileImage?: string;
    role: 'admin' | 'staff';
    permissions: Array<{ name: string; checked: boolean }>;
    rememberMe?: boolean;
  }
}

declare module 'next-auth/jwt' {
  interface JWT {
    id?: string;
    username?: string;
    position?: string;
    profileImage?: string;
    role?: 'admin' | 'staff';
    permissions?: Array<{ name: string; checked: boolean }>;
    rememberMe?: boolean;
    sessionExpiresAt?: string;
  }
}
