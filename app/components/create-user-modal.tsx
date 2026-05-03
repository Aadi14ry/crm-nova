'use client';

import { useState } from 'react';
import { X, Upload, Loader } from 'lucide-react';

interface CreateUserModalProps {
  isOpen: boolean;
  isEditing: boolean;
  formData: {
    fullName: string;
    email: string;
    username: string;
    password: string;
    role: 'admin' | 'staff';
    position: string;
    address: string;
    profileImage: string;
    permissions: Array<{ name: string; checked: boolean }>;
  };
  onFormChange: (data: any) => void;
  onSubmit: (e: React.FormEvent) => void;
  onCancel: () => void;
  error?: string | null;
  isSubmitting?: boolean;
}

const AVAILABLE_PERMISSIONS = [
  { name: 'Overview', key: 'overview' },
  { name: 'WhatsApp', key: 'whatsapp' },
  { name: 'Database', key: 'database' },
  { name: 'Analytics', key: 'analytics' },
  { name: 'Payments', key: 'payments' },
  { name: 'Prompts', key: 'prompts' },
  { name: 'Settings', key: 'settings' },
];

export function CreateUserModal({
  isOpen,
  isEditing,
  formData,
  onFormChange,
  onSubmit,
  onCancel,
  error,
  isSubmitting,
}: CreateUserModalProps) {
  const [imageUploadLoading, setImageUploadLoading] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handlePermissionChange = (permName: string) => {
    const existingPerm = formData.permissions.find((p) => p.name === permName);
    
    if (existingPerm) {
      // Toggle existing permission
      const updatedPermissions = formData.permissions.map((p) =>
        p.name === permName ? { ...p, checked: !p.checked } : p
      );
      onFormChange({ ...formData, permissions: updatedPermissions });
    } else {
      // Add new permission if it doesn't exist
      const updatedPermissions = [...formData.permissions, { name: permName, checked: true }];
      onFormChange({ ...formData, permissions: updatedPermissions });
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImageError(null);

    // Validate file size (max 5MB)
    const maxSize = 5 * 1024 * 1024;
    if (file.size > maxSize) {
      setImageError('Image size must be less than 5MB');
      return;
    }

    // Validate file type
    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      setImageError('Only JPEG, PNG, and WebP images are allowed');
      return;
    }

    try {
      setImageUploadLoading(true);

      // Read file as base64
      const reader = new FileReader();
      reader.onload = async (event) => {
        const base64Image = event.target?.result as string;

        // Upload to S3 via API
        const uploadResponse = await fetch('/api/users/upload-image', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: 'temp_' + Date.now(), // Use temp ID for new users
            image: base64Image,
            fileName: file.name,
          }),
        });

        const uploadData = await uploadResponse.json();

        if (uploadResponse.ok && uploadData.imageKey) {
          // Store the S3 key in formData
          onFormChange({ ...formData, profileImage: uploadData.imageKey });
          setImageError(null);
        } else {
          setImageError(uploadData.error || 'Failed to upload image');
        }
      };

      reader.onerror = () => {
        setImageError('Failed to read image file');
      };

      reader.readAsDataURL(file);
    } catch (err) {
      console.error('Image upload error:', err);
      setImageError('An error occurred while uploading the image');
    } finally {
      setImageUploadLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm overflow-y-auto">
      <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white shadow-xl my-8">
        {/* Header */}
        <div className="sticky top-0 border-b border-slate-200 px-6 py-4 flex items-center justify-between bg-white rounded-t-2xl">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              {isEditing ? 'Edit User' : 'Add New User'}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {isEditing ? 'Update user information and permissions' : 'Create a new team member account'}
            </p>
          </div>
          <button
            onClick={onCancel}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Content */}
        <form id="user-form" onSubmit={onSubmit} className="space-y-5 px-6 py-5 max-h-[calc(100vh-200px)] overflow-y-auto">
          {/* Error Alert */}
          {error && (
            <div className="rounded-lg bg-red-50 border border-red-200 p-3">
              <p className="text-sm text-red-600 font-medium">{error}</p>
            </div>
          )}

          {/* Profile Image */}
          <div className="space-y-2">
            <label className="block text-sm font-medium text-slate-900">Profile Image</label>
            
            {imageError && (
              <div className="rounded-lg bg-yellow-50 border border-yellow-200 p-2">
                <p className="text-xs text-yellow-600">{imageError}</p>
              </div>
            )}

            <div className="flex items-center gap-4">
              {formData.profileImage && (
                <div className="relative h-16 w-16">
                  {formData.profileImage.startsWith('users/') ? (
                    <div className="h-16 w-16 rounded-lg bg-nova-cyan/10 border border-nova-cyan/30 flex items-center justify-center">
                      <Upload className="h-6 w-6 text-nova-cyan" />
                    </div>
                  ) : (
                    <img
                      src={formData.profileImage}
                      alt="Profile"
                      className="h-16 w-16 rounded-lg object-cover border border-slate-200"
                    />
                  )}
                </div>
              )}
              
              <div className="flex-1">
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  disabled={imageUploadLoading}
                  className="block w-full text-sm text-slate-500
                    file:mr-4 file:py-2 file:px-4
                    file:rounded-lg file:border-0
                    file:text-sm file:font-semibold
                    file:bg-nova-cyan/10 file:text-nova-blue
                    hover:file:bg-nova-cyan/20
                    disabled:opacity-50 disabled:cursor-not-allowed"
                />
                {imageUploadLoading && (
                  <div className="flex items-center gap-2 mt-2">
                    <Loader className="h-4 w-4 text-nova-cyan animate-spin" />
                    <span className="text-xs text-slate-500">Uploading image...</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Two Column Layout */}
          <div className="grid grid-cols-2 gap-4">
            {/* Full Name */}
            <div className="space-y-2">
              <label className="block text-sm font-medium text-slate-900">Full Name *</label>
              <input
                type="text"
                required
                value={formData.fullName}
                onChange={(e) => onFormChange({ ...formData, fullName: e.target.value })}
                placeholder="John Doe"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm placeholder:text-slate-400 focus:border-nova-cyan focus:outline-none focus:ring-2 focus:ring-nova-cyan/20"
              />
            </div>

            {/* Email */}
            <div className="space-y-2">
              <label className="block text-sm font-medium text-slate-900">Email *</label>
              <input
                type="email"
                required
                value={formData.email}
                onChange={(e) => onFormChange({ ...formData, email: e.target.value })}
                placeholder="john@example.com"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm placeholder:text-slate-400 focus:border-nova-cyan focus:outline-none focus:ring-2 focus:ring-nova-cyan/20"
              />
            </div>

            {/* Username */}
            <div className="space-y-2">
              <label className="block text-sm font-medium text-slate-900">Username *</label>
              <input
                type="text"
                required
                value={formData.username}
                onChange={(e) => onFormChange({ ...formData, username: e.target.value })}
                placeholder="johndoe"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm placeholder:text-slate-400 focus:border-nova-cyan focus:outline-none focus:ring-2 focus:ring-nova-cyan/20"
              />
            </div>

            {/* Password */}
            <div className="space-y-2">
              <label className="block text-sm font-medium text-slate-900">Password {!isEditing && '*'}</label>
              <input
                type="password"
                required={!isEditing}
                value={formData.password}
                onChange={(e) => onFormChange({ ...formData, password: e.target.value })}
                placeholder={isEditing ? 'Leave empty to keep current password' : 'Min 8 characters'}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm placeholder:text-slate-400 focus:border-nova-cyan focus:outline-none focus:ring-2 focus:ring-nova-cyan/20"
              />
            </div>

            {/* Position */}
            <div className="space-y-2">
              <label className="block text-sm font-medium text-slate-900">Role *</label>
              <select
                value={formData.role}
                onChange={(e) => onFormChange({ ...formData, role: e.target.value as 'admin' | 'staff' })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-nova-cyan focus:outline-none focus:ring-2 focus:ring-nova-cyan/20"
              >
                <option value="staff">Staff</option>
                <option value="admin">Admin</option>
              </select>
            </div>

            {/* Position */}
            <div className="space-y-2">
              <label className="block text-sm font-medium text-slate-900">Position</label>
              <input
                type="text"
                value={formData.position}
                onChange={(e) => onFormChange({ ...formData, position: e.target.value })}
                placeholder="e.g., Manager, Developer"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm placeholder:text-slate-400 focus:border-nova-cyan focus:outline-none focus:ring-2 focus:ring-nova-cyan/20"
              />
            </div>

            {/* Address */}
            <div className="space-y-2">
              <label className="block text-sm font-medium text-slate-900">Address</label>
              <input
                type="text"
                value={formData.address}
                onChange={(e) => onFormChange({ ...formData, address: e.target.value })}
                placeholder="Street address"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm placeholder:text-slate-400 focus:border-nova-cyan focus:outline-none focus:ring-2 focus:ring-nova-cyan/20"
              />
            </div>
          </div>

          {/* Permissions Section */}
          <div className="space-y-3 border-t border-slate-100 pt-5">
            <p className="text-sm font-semibold text-slate-900">Sidebar Access Permissions</p>
            <p className="text-xs text-slate-500">Select which sections this user can access</p>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {AVAILABLE_PERMISSIONS.map((perm) => {
                const isChecked =
                  formData.permissions.find((p) => p.name === perm.name)?.checked || false;
                return (
                  <label
                    key={perm.key}
                    className="flex items-center gap-2 rounded-lg border border-slate-200 p-3 cursor-pointer transition hover:bg-slate-50"
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => handlePermissionChange(perm.name)}
                      className="h-4 w-4 rounded border-slate-300 text-nova-cyan focus:ring-nova-cyan"
                    />
                    <span className="text-sm font-medium text-slate-700">{perm.name}</span>
                  </label>
                );
              })}
            </div>
          </div>
        </form>

        {/* Footer */}
        <div className="border-t border-slate-200 flex gap-2 px-6 py-4 bg-slate-50 rounded-b-2xl">
          <button
            type="button"
            onClick={onCancel}
            disabled={isSubmitting}
            className="flex-1 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="user-form"
            disabled={isSubmitting}
            className="flex-1 rounded-lg bg-nova-cyan px-4 py-2 text-sm font-semibold text-white transition hover:bg-nova-blue disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSubmitting ? (isEditing ? 'Updating...' : 'Creating...') : (isEditing ? 'Update User' : 'Create User')}
          </button>
        </div>
      </div>
    </div>
  );
}
