import { queryDb } from '@/lib/whatsapp/db';
import bcrypt from 'bcrypt';

interface UserPermission {
  name: string;
  checked: boolean;
}

interface User {
  id: string;
  fullName: string;
  email: string;
  username: string;
  role: 'admin' | 'staff';
  position: string;
  address: string;
  profileImage?: string;
  permissions: UserPermission[];
  createdAt: string;
}

interface UserRow {
  id: string;
  full_name: string;
  email: string;
  username: string;
  role: 'admin' | 'staff';
  position: string;
  address: string;
  profile_image?: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

const USER_QUERY_OPTIONS = { autoBootstrapSchema: false } as const;

export async function getAllUsers(): Promise<User[]> {
  const result = await queryDb<{
    id: string;
    full_name: string;
    email: string;
    username: string;
    role: 'admin' | 'staff';
    position: string;
    address: string;
    profile_image?: string;
    is_active: boolean;
    created_at: string;
    updated_at: string;
    permissions: Array<{ name: string; checked: boolean }>;
  }>(
    `
      SELECT 
        u.id,
        u.full_name,
        u.email,
        u.username,
        u.role,
        u.position,
        u.address,
        u.profile_image,
        u.is_active,
        u.created_at,
        u.updated_at,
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
      WHERE u.is_active = true
      GROUP BY u.id, u.full_name, u.email, u.username, u.role, u.position, u.address, u.profile_image, u.is_active, u.created_at, u.updated_at
      ORDER BY u.created_at DESC
    `,
    [],
    USER_QUERY_OPTIONS,
  );

  return result.rows.map((row) => ({
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    username: row.username,
    role: row.role,
    position: row.position,
    address: row.address,
    profileImage: row.profile_image,
    permissions: row.permissions || [],
    createdAt: new Date(row.created_at).toISOString().split('T')[0],
  }));
}

export async function getUserById(id: string): Promise<User | null> {
  const result = await queryDb<{
    id: string;
    full_name: string;
    email: string;
    username: string;
    role: 'admin' | 'staff';
    position: string;
    address: string;
    profile_image?: string;
    is_active: boolean;
    created_at: string;
    updated_at: string;
    permissions: Array<{ name: string; checked: boolean }>;
  }>(
    `
      SELECT 
        u.id,
        u.full_name,
        u.email,
        u.username,
        u.role,
        u.position,
        u.address,
        u.profile_image,
        u.is_active,
        u.created_at,
        u.updated_at,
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
      GROUP BY u.id, u.full_name, u.email, u.username, u.role, u.position, u.address, u.profile_image, u.is_active, u.created_at, u.updated_at
    `,
    [id],
    USER_QUERY_OPTIONS,
  );

  const row = result.rows[0];
  if (!row) return null;

  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    username: row.username,
    role: row.role,
    position: row.position,
    address: row.address,
    profileImage: row.profile_image,
    permissions: row.permissions || [],
    createdAt: new Date(row.created_at).toISOString().split('T')[0],
  };
}

export async function createUser(
  fullName: string,
  email: string,
  username: string,
  password: string,
  role: 'admin' | 'staff' = 'staff',
  position?: string,
  address?: string,
  profileImage?: string,
  permissions?: string[],
): Promise<User> {
  // Hash password
  const passwordHash = await bcrypt.hash(password, 10);

  const result = await queryDb<UserRow>(
    `
      INSERT INTO users (full_name, email, username, password_hash, role, position, address, profile_image)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING id, full_name, email, username, role, position, address, profile_image, is_active, created_at, updated_at
    `,
    [fullName, email, username, passwordHash, role, position || null, address || null, profileImage || null],
    USER_QUERY_OPTIONS,
  );

  const user = result.rows[0];

  // Add permissions
  if (permissions && permissions.length > 0) {
    for (const perm of permissions) {
      await queryDb(
        `INSERT INTO user_permissions (user_id, permission_name) VALUES ($1, $2)`,
        [user.id, perm],
        USER_QUERY_OPTIONS,
      );
    }
  }

  return {
    id: user.id,
    fullName: user.full_name,
    email: user.email,
    username: user.username,
    role: user.role,
    position: user.position,
    address: user.address,
    profileImage: user.profile_image,
    permissions: permissions?.map((p) => ({ name: p, checked: true })) || [],
    createdAt: new Date(user.created_at).toISOString().split('T')[0],
  };
}

export async function updateUser(
  id: string,
  fullName: string,
  email: string,
  username: string,
  role: 'admin' | 'staff' = 'staff',
  position?: string,
  address?: string,
  profileImage?: string,
  password?: string,
  permissions?: string[],
): Promise<User | null> {
  let query = `
    UPDATE users
    SET full_name = $2, email = $3, username = $4, role = $5, position = $6, address = $7, profile_image = $8
  `;
  let params: any[] = [id, fullName, email, username, role, position || null, address || null, profileImage || null];

  if (password) {
    const passwordHash = await bcrypt.hash(password, 10);
    query += `, password_hash = $9`;
    params.push(passwordHash);
  }

  query += ` WHERE id = $1 AND is_active = true RETURNING id, full_name, email, username, role, position, address, profile_image, is_active, created_at, updated_at`;

  const result = await queryDb<UserRow>(query, params, USER_QUERY_OPTIONS);
  const user = result.rows[0];
  if (!user) return null;

  // Update permissions
  if (permissions !== undefined) {
    // Delete existing permissions
    await queryDb(`DELETE FROM user_permissions WHERE user_id = $1`, [id], USER_QUERY_OPTIONS);

    // Add new permissions
    if (permissions.length > 0) {
      for (const perm of permissions) {
        await queryDb(
          `INSERT INTO user_permissions (user_id, permission_name) VALUES ($1, $2)`,
          [id, perm],
          USER_QUERY_OPTIONS,
        );
      }
    }
  }

  return {
    id: user.id,
    fullName: user.full_name,
    email: user.email,
    username: user.username,
    role: user.role,
    position: user.position,
    address: user.address,
    profileImage: user.profile_image,
    permissions: permissions?.map((p) => ({ name: p, checked: true })) || [],
    createdAt: new Date(user.created_at).toISOString().split('T')[0],
  };
}

export async function deleteUser(id: string): Promise<boolean> {
  const result = await queryDb(
    `UPDATE users SET is_active = false, updated_at = NOW() WHERE id = $1 AND is_active = true RETURNING id`,
    [id],
    USER_QUERY_OPTIONS,
  );

  return result.rows.length > 0;
}
