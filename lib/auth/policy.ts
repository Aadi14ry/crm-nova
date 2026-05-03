export type AppRole = 'admin' | 'staff';

export type FeatureKey =
  | 'overview'
  | 'whatsapp'
  | 'database'
  | 'analytics'
  | 'payments'
  | 'prompts'
  | 'users'
  | 'gemini'
  | 'settings';

export interface PermissionClaim {
  name: string;
  checked: boolean;
}

const ADMIN_ONLY_FEATURES = new Set<FeatureKey>(['prompts', 'users', 'settings']);

const FEATURE_PERMISSION_MAP: Record<FeatureKey, string | null> = {
  overview: null,
  whatsapp: 'WhatsApp',
  database: 'Database',
  analytics: 'Analytics',
  payments: 'Payments',
  prompts: 'Prompts',
  users: null,
  gemini: null,
  settings: 'Settings',
};

const FEATURE_ROUTE_MAP: Array<{ feature: FeatureKey; prefixes: string[] }> = [
  { feature: 'users', prefixes: ['/users'] },
  { feature: 'prompts', prefixes: ['/prompts'] },
  { feature: 'settings', prefixes: ['/settings'] },
  { feature: 'whatsapp', prefixes: ['/whatsapp'] },
  { feature: 'database', prefixes: ['/database'] },
  { feature: 'analytics', prefixes: ['/analytics'] },
  { feature: 'payments', prefixes: ['/payments'] },
  { feature: 'gemini', prefixes: ['/gemini'] },
  { feature: 'overview', prefixes: ['/'] },
];

const FEATURE_DEFAULT_ROUTE_MAP: Record<FeatureKey, string> = {
  overview: '/',
  whatsapp: '/whatsapp',
  database: '/database',
  analytics: '/analytics',
  payments: '/payments',
  prompts: '/prompts',
  users: '/users',
  gemini: '/gemini',
  settings: '/settings',
};

const FEATURE_FALLBACK_ORDER: FeatureKey[] = [
  'overview',
  'whatsapp',
  'database',
  'analytics',
  'payments',
  'gemini',
  'prompts',
  'users',
  'settings',
];

function normalizePermissionName(name: string) {
  return name.trim().toLowerCase();
}

export function normalizeRole(role: unknown): AppRole {
  return role === 'admin' ? 'admin' : 'staff';
}

export function normalizePermissionClaims(value: unknown): PermissionClaim[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((entry) => {
      if (!entry || typeof entry !== 'object') {
        return null;
      }

      const record = entry as { name?: unknown; checked?: unknown };
      const name = typeof record.name === 'string' ? record.name.trim() : '';

      if (!name) {
        return null;
      }

      return {
        name,
        checked: Boolean(record.checked),
      };
    })
    .filter((entry): entry is PermissionClaim => entry !== null);
}

export function hasPermission(permissions: PermissionClaim[], permissionName: string) {
  const normalizedTarget = normalizePermissionName(permissionName);
  return permissions.some(
    (permission) =>
      permission.checked && normalizePermissionName(permission.name) === normalizedTarget,
  );
}

export function canAccessFeature(
  claims: { role?: unknown; permissions?: unknown },
  feature: FeatureKey,
) {
  const role = normalizeRole(claims.role);

  if (role === 'admin') {
    return true;
  }

  if (ADMIN_ONLY_FEATURES.has(feature)) {
    return false;
  }

  const requiredPermission = FEATURE_PERMISSION_MAP[feature];
  if (!requiredPermission) {
    return true;
  }

  return hasPermission(normalizePermissionClaims(claims.permissions), requiredPermission);
}

export function resolveFeatureFromPathname(pathname: string): FeatureKey | null {
  for (const entry of FEATURE_ROUTE_MAP) {
    for (const prefix of entry.prefixes) {
      if (prefix === '/' && pathname === '/') {
        return entry.feature;
      }

      if (prefix !== '/' && (pathname === prefix || pathname.startsWith(`${prefix}/`))) {
        return entry.feature;
      }
    }
  }

  return null;
}

export function resolveFallbackPath(claims: { role?: unknown; permissions?: unknown }) {
  for (const feature of FEATURE_FALLBACK_ORDER) {
    if (canAccessFeature(claims, feature)) {
      return FEATURE_DEFAULT_ROUTE_MAP[feature];
    }
  }

  return '/';
}

