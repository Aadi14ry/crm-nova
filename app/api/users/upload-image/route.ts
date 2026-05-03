import { NextRequest, NextResponse } from 'next/server';
import { uploadUserProfileImage } from '@/lib/users/s3';
import { requireAuthSession, isAdmin } from '@/lib/auth/authorization';

// POST /api/users/upload-image - Upload user profile image to S3
export async function POST(request: NextRequest) {
  try {
    const authResult = await requireAuthSession();
    if ('error' in authResult) {
      return authResult.error;
    }

    const body = await request.json();
    const { userId, image, fileName } = body;

    if (!userId || !image || !fileName) {
      return NextResponse.json(
        { error: 'userId, image, and fileName are required' },
        { status: 400 },
      );
    }

    const canUpload = isAdmin(authResult.session) || authResult.session.user.id === userId;
    if (!canUpload) {
      return NextResponse.json(
        { error: 'You are not allowed to upload this image' },
        { status: 403 },
      );
    }

    // Convert base64 to buffer
    const base64Data = image.split(',')[1] || image;
    const buffer = Buffer.from(base64Data, 'base64');

    // Validate file size (max 5MB)
    const maxSize = 5 * 1024 * 1024;
    if (buffer.length > maxSize) {
      return NextResponse.json(
        { error: 'Image size must be less than 5MB' },
        { status: 400 },
      );
    }

    // Determine MIME type
    const mimeType = image.startsWith('data:') 
      ? image.substring(5, image.indexOf(';'))
      : 'image/jpeg';

    // Validate MIME type
    const allowedMimes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!allowedMimes.includes(mimeType)) {
      return NextResponse.json(
        { error: 'Only JPEG, PNG, and WebP images are allowed' },
        { status: 400 },
      );
    }

    // Upload to S3
    const s3Key = await uploadUserProfileImage(userId, buffer, fileName, mimeType);

    return NextResponse.json(
      { 
        success: true,
        imageKey: s3Key,
        message: 'Image uploaded successfully'
      },
      { status: 200 },
    );
  } catch (error) {
    console.error('Error uploading image:', error);
    return NextResponse.json(
      { error: 'Failed to upload image' },
      { status: 500 },
    );
  }
}
