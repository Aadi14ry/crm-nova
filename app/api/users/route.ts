import { NextRequest, NextResponse } from 'next/server';
import { getAllUsers, createUser } from '@/lib/users/repository';
import { requireAdminSession } from '@/lib/auth/authorization';
import { normalizeRole } from '@/lib/auth/policy';

// GET /api/users - Get all users
export async function GET(request: NextRequest) {
  try {
    const authResult = await requireAdminSession();
    if ('error' in authResult) {
      return authResult.error;
    }

    const users = await getAllUsers();
    return NextResponse.json({ users });
  } catch (error) {
    console.error('Error fetching users:', error);
    return NextResponse.json(
      { error: 'Failed to fetch users' },
      { status: 500 },
    );
  }
}

// POST /api/users - Create a new user
export async function POST(request: NextRequest) {
  try {
    const authResult = await requireAdminSession();
    if ('error' in authResult) {
      return authResult.error;
    }

    const body = await request.json();
    const {
      fullName,
      email,
      username,
      password,
      role,
      position,
      address,
      profileImage,
      permissions,
    } = body;

    // Validation
    if (!fullName || !email || !username || !password) {
      return NextResponse.json(
        { error: 'Full name, email, username, and password are required' },
        { status: 400 },
      );
    }

    if (password.length < 6) {
      return NextResponse.json(
        { error: 'Password must be at least 6 characters' },
        { status: 400 },
      );
    }

    if (role && role !== 'admin' && role !== 'staff') {
      return NextResponse.json(
        { error: 'Role must be either admin or staff' },
        { status: 400 },
      );
    }

    const permissionsArray = permissions
      ?.filter((p: any) => p.checked === true)
      .map((p: any) => p.name) || [];

    const user = await createUser(
      fullName,
      email,
      username,
      password,
      normalizeRole(role),
      position,
      address,
      profileImage,
      permissionsArray,
    );

    return NextResponse.json({ user }, { status: 201 });
  } catch (error: any) {
    console.error('Error creating user:', error);
    if (error.message?.includes('duplicate key')) {
      return NextResponse.json(
        { error: 'Email or username already exists' },
        { status: 409 },
      );
    }
    return NextResponse.json(
      { error: 'Failed to create user' },
      { status: 500 },
    );
  }
}
