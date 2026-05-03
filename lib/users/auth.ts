import { queryDb } from '@/lib/whatsapp/db';
import bcrypt from 'bcrypt';

interface UserCredentials {
  id: string;
  fullName: string;
  email: string;
  username: string;
  position?: string;
  profileImage?: string;
  role: 'admin' | 'staff';
  permissions: Array<{ name: string; checked: boolean }>;
}

export type AuthFailureReason =
  | 'success'
  | 'empty_identifier'
  | 'empty_password'
  | 'user_not_found'
  | 'inactive_user'
  | 'missing_password_hash'
  | 'invalid_password'
  | 'query_error';

export interface AuthenticateUserResult {
  user: UserCredentials | null;
  reason: AuthFailureReason;
}

function shouldEmitAuthDiagnostics() {
  const raw = process.env.NOVAAXIS_AUTH_DIAGNOSTICS?.trim().toLowerCase();

  if (raw === 'true' || raw === '1' || raw === 'yes' || raw === 'on') {
    return true;
  }

  if (raw === 'false' || raw === '0' || raw === 'no' || raw === 'off') {
    return false;
  }

  return process.env.NODE_ENV !== 'production';
}

function maskLocalPart(localPart: string) {
  if (localPart.length <= 1) {
    return '*';
  }

  if (localPart.length === 2) {
    return `${localPart[0]}*`;
  }

  return `${localPart[0]}${'*'.repeat(Math.max(1, localPart.length - 2))}${localPart[localPart.length - 1]}`;
}

function maskIdentifier(value: string) {
  const normalized = value.trim();
  if (!normalized) {
    return '<empty>';
  }

  const atIndex = normalized.indexOf('@');
  if (atIndex > 0 && atIndex < normalized.length - 1) {
    const local = normalized.slice(0, atIndex);
    const domain = normalized.slice(atIndex + 1);
    return `${maskLocalPart(local)}@${domain}`;
  }

  if (normalized.length <= 2) {
    return `${normalized[0] ?? '*'}*`;
  }

  return `${normalized[0]}${'*'.repeat(Math.max(1, normalized.length - 2))}${normalized[normalized.length - 1]}`;
}

function emitAuthDiagnostics(
  reason: Exclude<AuthFailureReason, 'success'>,
  details: {
    identifier: string;
    userId?: string;
    role?: string;
    isActive?: boolean;
    hasPasswordHash?: boolean;
    message?: string;
  },
) {
  if (!shouldEmitAuthDiagnostics()) {
    return;
  }

  const payload = {
    reason,
    identifier: maskIdentifier(details.identifier),
    userId: details.userId,
    role: details.role,
    isActive: details.isActive,
    hasPasswordHash: details.hasPasswordHash,
    message: details.message,
  };

  if (reason === 'query_error') {
    console.error('[auth] Credential authentication error', payload);
    return;
  }

  console.warn('[auth] Credential authentication rejected', payload);
}

/**
 * Authenticate user by email/username and password
 * Returns user data and failure reason for diagnostics.
 */
export async function authenticateUser(
  emailOrUsername: string,
  password: string
): Promise<AuthenticateUserResult> {
  const normalizedEmailOrUsername = emailOrUsername.trim();

  if (!normalizedEmailOrUsername) {
    emitAuthDiagnostics('empty_identifier', {
      identifier: emailOrUsername,
    });

    return {
      user: null,
      reason: 'empty_identifier',
    };
  }

  if (!password) {
    emitAuthDiagnostics('empty_password', {
      identifier: normalizedEmailOrUsername,
    });

    return {
      user: null,
      reason: 'empty_password',
    };
  }

  try {
    const result = await queryDb<{
      id: string;
      full_name: string;
      email: string;
      username: string;
      position: string;
      profile_image?: string;
      role: 'admin' | 'staff';
      password_hash: string;
      is_active: boolean;
      permissions: Array<{ name: string; checked: boolean }>;
    }>(
      `
        SELECT 
          u.id,
          u.full_name,
          u.email,
          u.username,
          u.position,
          u.profile_image,
          u.role,
          u.password_hash,
          u.is_active,
          COALESCE(
            jsonb_agg(
              jsonb_build_object(
                'name', up.permission_name,
                'checked', true
              ) ORDER BY up.permission_name
            ) FILTER (WHERE up.permission_name IS NOT NULL),
            '[]'::jsonb
          ) as permissions
        FROM users u
        LEFT JOIN user_permissions up ON u.id = up.user_id
        WHERE LOWER(u.email) = LOWER($1) OR LOWER(u.username) = LOWER($1)
        GROUP BY u.id, u.full_name, u.email, u.username, u.position, u.profile_image, u.role, u.password_hash, u.is_active
        ORDER BY CASE
          WHEN LOWER(u.email) = LOWER($1) THEN 0
          WHEN LOWER(u.username) = LOWER($1) THEN 1
          ELSE 2
        END
        LIMIT 1
      `,
      [normalizedEmailOrUsername],
      { autoBootstrapSchema: false },
    );

    if (result.rows.length === 0) {
      emitAuthDiagnostics('user_not_found', {
        identifier: normalizedEmailOrUsername,
      });

      return {
        user: null,
        reason: 'user_not_found',
      };
    }

    const user = result.rows[0];

    if (!user.is_active) {
      emitAuthDiagnostics('inactive_user', {
        identifier: normalizedEmailOrUsername,
        userId: user.id,
        role: user.role,
        isActive: user.is_active,
      });

      return {
        user: null,
        reason: 'inactive_user',
      };
    }

    if (!user.password_hash) {
      emitAuthDiagnostics('missing_password_hash', {
        identifier: normalizedEmailOrUsername,
        userId: user.id,
        role: user.role,
        isActive: user.is_active,
        hasPasswordHash: false,
      });

      return {
        user: null,
        reason: 'missing_password_hash',
      };
    }

    // Verify password
    const isPasswordValid = await bcrypt.compare(password, user.password_hash);

    if (!isPasswordValid) {
      emitAuthDiagnostics('invalid_password', {
        identifier: normalizedEmailOrUsername,
        userId: user.id,
        role: user.role,
        isActive: user.is_active,
        hasPasswordHash: true,
      });

      return {
        user: null,
        reason: 'invalid_password',
      };
    }

    return {
      user: {
        id: user.id,
        fullName: user.full_name,
        email: user.email,
        username: user.username,
        position: user.position,
        profileImage: user.profile_image,
        role: user.role,
        permissions: user.permissions || [],
      },
      reason: 'success',
    };
  } catch (error) {
    emitAuthDiagnostics('query_error', {
      identifier: normalizedEmailOrUsername,
      message: error instanceof Error ? error.message : String(error),
    });

    return {
      user: null,
      reason: 'query_error',
    };
  }
}

/**
 * Get user by ID (for session)
 */
export async function getUserForSession(id: string): Promise<UserCredentials | null> {
  try {
    const result = await queryDb<{
      id: string;
      full_name: string;
      email: string;
      username: string;
      position: string;
      profile_image?: string;
      role: 'admin' | 'staff';
      is_active: boolean;
      permissions: Array<{ name: string; checked: boolean }>;
    }>(
      `
        SELECT 
          u.id,
          u.full_name,
          u.email,
          u.username,
          u.position,
          u.profile_image,
          u.role,
          u.is_active,
          COALESCE(
            jsonb_agg(
              jsonb_build_object(
                'name', up.permission_name,
                'checked', true
              ) ORDER BY up.permission_name
            ) FILTER (WHERE up.permission_name IS NOT NULL),
            '[]'::jsonb
          ) as permissions
        FROM users u
        LEFT JOIN user_permissions up ON u.id = up.user_id
        WHERE u.id = $1 AND u.is_active = true
        GROUP BY u.id, u.full_name, u.email, u.username, u.position, u.profile_image, u.role, u.is_active
      `,
      [id],
      { autoBootstrapSchema: false },
    );

    if (result.rows.length === 0) {
      return null;
    }

    const user = result.rows[0];
    return {
      id: user.id,
      fullName: user.full_name,
      email: user.email,
      username: user.username,
      position: user.position,
      profileImage: user.profile_image,
      role: user.role,
      permissions: user.permissions || [],
    };
  } catch (error) {
    console.error('Get user error:', error);
    return null;
  }
}
