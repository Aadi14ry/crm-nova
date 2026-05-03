import { NextRequest, NextResponse } from 'next/server';
import { getUserById, updateUser, deleteUser } from '@/lib/users/repository';
import { requireAdminSession } from '@/lib/auth/authorization';
import { normalizeRole } from '@/lib/auth/policy';

// GET /api/users/:id - Get a specific user
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const authResult = await requireAdminSession();
    if ('error' in authResult) {
      return authResult.error;
    }

    const { id } = await params;
    const user = await getUserById(id);
    if (!user) {
      return NextResponse.json(
        { error: 'User not found' },
        { status: 404 },
      );
    }
    return NextResponse.json({ user });
  } catch (error) {
    console.error('Error fetching user:', error);
    return NextResponse.json(
      { error: 'Failed to fetch user' },
      { status: 500 },
    );
  }
}

// PUT /api/users/:id - Update a user
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const authResult = await requireAdminSession();
    if ('error' in authResult) {
      return authResult.error;
    }

    const { id } = await params;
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

    if (!fullName || !email || !username) {
      return NextResponse.json(
        { error: 'Full name, email, and username are required' },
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

    const user = await updateUser(
      id,
      fullName,
      email,
      username,
      normalizeRole(role),
      position,
      address,
      profileImage,
      password,
      permissionsArray,
    );

    if (!user) {
      return NextResponse.json(
        { error: 'User not found' },
        { status: 404 },
      );
    }

    return NextResponse.json({ user });
  } catch (error: any) {
    console.error('Error updating user:', error);
    if (error.message?.includes('duplicate key')) {
      return NextResponse.json(
        { error: 'Email or username already exists' },
        { status: 409 },
      );
    }
    return NextResponse.json(
      { error: 'Failed to update user' },
      { status: 500 },
    );
  }
}

// DELETE /api/users/:id - Delete a user
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const authResult = await requireAdminSession();
    if ('error' in authResult) {
      return authResult.error;
    }

    const { id } = await params;
    const success = await deleteUser(id);
    if (!success) {
      return NextResponse.json(
        { error: 'User not found' },
        { status: 404 },
      );
    }
    return NextResponse.json({ message: 'User deleted successfully' });
  } catch (error) {
    console.error('Error deleting user:', error);
    return NextResponse.json(
      { error: 'Failed to delete user' },
      { status: 500 },
    );
  }
}
