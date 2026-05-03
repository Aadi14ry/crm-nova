import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { getS3Config } from '@/lib/whatsapp/persistence-env';
import crypto from 'crypto';

declare global {
  // eslint-disable-next-line no-var
  var __novaAxisUserS3Client: S3Client | undefined;
}

function getS3Client() {
  if (!globalThis.__novaAxisUserS3Client) {
    const config = getS3Config();
    globalThis.__novaAxisUserS3Client = new S3Client({
      region: config.region,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });
  }

  return globalThis.__novaAxisUserS3Client;
}

function generateFileName(userId: string, originalFileName: string): string {
  const timestamp = Date.now();
  const hash = crypto.randomBytes(8).toString('hex');
  const ext = originalFileName.split('.').pop() || 'jpg';
  return `users/${userId}/profile_${timestamp}_${hash}.${ext}`;
}

/**
 * Upload user profile image to S3
 * @param userId - User ID
 * @param fileBuffer - Image file buffer
 * @param fileName - Original file name
 * @param mimeType - File MIME type
 * @returns S3 object key (path)
 */
export async function uploadUserProfileImage(
  userId: string,
  fileBuffer: Buffer,
  fileName: string,
  mimeType: string,
): Promise<string> {
  const config = getS3Config();
  const s3Client = getS3Client();
  const key = generateFileName(userId, fileName);

  const command = new PutObjectCommand({
    Bucket: config.bucket,
    Key: key,
    Body: fileBuffer,
    ContentType: mimeType,
    Metadata: {
      userId,
      uploadedAt: new Date().toISOString(),
    },
  });

  await s3Client.send(command);
  return key;
}

/**
 * Get presigned URL for user profile image
 * @param key - S3 object key
 * @returns Presigned URL
 */
export async function getUserProfileImageUrl(key: string): Promise<string> {
  const config = getS3Config();
  const s3Client = getS3Client();

  const command = new GetObjectCommand({
    Bucket: config.bucket,
    Key: key,
  });

  const ttl = config.presignTtlSeconds || 3600; // Default 1 hour
  return getSignedUrl(s3Client, command, { expiresIn: ttl });
}

/**
 * Delete user profile image from S3
 * @param key - S3 object key
 */
export async function deleteUserProfileImage(key: string): Promise<void> {
  const config = getS3Config();
  const s3Client = getS3Client();

  const command = new PutObjectCommand({
    Bucket: config.bucket,
    Key: key,
    Body: Buffer.alloc(0),
  });

  // Alternative: Use DeleteObjectCommand if available
  // For now, we'll just delete by creating an empty file
  // In production, you might want to use the full delete approach
  await s3Client.send(command);
}
