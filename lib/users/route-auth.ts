import { requireApiSession } from '@/lib/users/api-session';

export async function requireUserSession() {
  return requireApiSession();
}

