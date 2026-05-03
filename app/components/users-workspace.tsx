'use client';

import { useState, useEffect } from 'react';
import { Plus, Trash2, Edit2, Shield, Mail, MapPin, User as UserIcon } from 'lucide-react';
import { CreateUserModal } from './create-user-modal';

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

export function UsersWorkspace() {
  const [users, setUsers] = useState<User[]>([]);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    username: '',
    password: '',
    role: 'staff' as 'admin' | 'staff',
    position: '',
    address: '',
    profileImage: '',
    permissions: [] as UserPermission[],
  });

  useEffect(() => {
    loadUsers();
  }, []);

  const loadUsers = async () => {
    try {
      setIsLoading(true);
      const response = await fetch('/api/users');
      if (response.ok) {
        const data = await response.json();
        setUsers(data.users || []);
      }
    } catch (error) {
      console.error('Error loading users:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    
    if (!formData.fullName.trim() || !formData.email.trim() || !formData.username.trim()) {
      setError('Full name, email, and username are required');
      return;
    }

    if (!formData.password.trim()) {
      setError('Password is required');
      return;
    }

    if (formData.password.length < 6) {
      setError('Password must be at least 6 characters');
      return;
    }

    try {
      setIsSubmitting(true);
      const response = await fetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });

      const data = await response.json();

      if (response.ok) {
        setFormData({
          fullName: '',
          email: '',
          username: '',
          password: '',
          role: 'staff',
          position: '',
          address: '',
          profileImage: '',
          permissions: [],
        });
        setIsCreateOpen(false);
        setError(null);
        await loadUsers();
      } else {
        setError(data.error || 'Failed to create user');
        console.error('Create user error:', data);
      }
    } catch (error) {
      console.error('Error creating user:', error);
      setError('An error occurred while creating the user. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (confirm('Are you sure you want to delete this user?')) {
      try {
        const response = await fetch(`/api/users/${id}`, {
          method: 'DELETE',
        });

        if (response.ok) {
          await loadUsers();
        }
      } catch (error) {
        console.error('Error deleting user:', error);
      }
    }
  };

  const handleEdit = (user: User) => {
    const PERMISSIONS = ['Overview', 'WhatsApp', 'Database', 'Analytics', 'Payments', 'Prompts', 'Settings'];
    const userPermissionSet = new Set(user.permissions.map((p) => p.name));
    
    setFormData({
      fullName: user.fullName,
      email: user.email,
      username: user.username,
      password: '',
      role: user.role || 'staff',
      position: user.position,
      address: user.address,
      profileImage: user.profileImage || '',
      permissions: PERMISSIONS.map((p) => ({ name: p, checked: userPermissionSet.has(p) })),
    });
    setEditingId(user.id);
    setIsCreateOpen(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    
    if (!editingId || !formData.fullName.trim() || !formData.email.trim()) return;

    try {
      setIsSubmitting(true);
      const response = await fetch(`/api/users/${editingId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });

      const data = await response.json();

      if (response.ok) {
        setFormData({
          fullName: '',
          email: '',
          username: '',
          password: '',
          role: 'staff',
          position: '',
          address: '',
          profileImage: '',
          permissions: [],
        });
        setEditingId(null);
        setIsCreateOpen(false);
        setError(null);
        await loadUsers();
      } else {
        setError(data.error || 'Failed to update user');
        console.error('Update user error:', data);
      }
    } catch (error) {
      console.error('Error updating user:', error);
      setError('An error occurred while updating the user. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancel = () => {
    setFormData({
      fullName: '',
      email: '',
      username: '',
      password: '',
      role: 'staff',
      position: '',
      address: '',
      profileImage: '',
      permissions: [],
    });
    setEditingId(null);
    setIsCreateOpen(false);
    setError(null);
  };

  const handleOpenCreate = () => {
    const PERMISSIONS = ['Overview', 'WhatsApp', 'Database', 'Analytics', 'Payments', 'Prompts', 'Settings'];
    setFormData({
      fullName: '',
      email: '',
      username: '',
      password: '',
      role: 'staff',
      position: '',
      address: '',
      profileImage: '',
      permissions: PERMISSIONS.map((p) => ({ name: p, checked: false })),
    });
    setEditingId(null);
    setIsCreateOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="rounded-2xl border border-nova-cyan/20 bg-gradient-to-r from-white via-white to-nova-cyan/10 p-5 sm:p-6">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-nova-cyan">Team Management</p>
        <h2 className="mt-2 text-xl font-semibold text-nova-navy sm:text-2xl">Users & Permissions</h2>
        <p className="mt-2 max-w-3xl text-sm text-slate-600">
          Manage team members, assign permissions, and control sidebar access for your organization.
        </p>
      </section>

      {/* Users List */}
      <div className="space-y-4">
        <button
          onClick={handleOpenCreate}
          className="inline-flex items-center gap-2 rounded-lg border border-nova-cyan/30 bg-nova-cyan/10 px-3.5 py-2 text-sm font-semibold text-nova-blue transition hover:bg-nova-cyan/20"
        >
          <Plus className="h-4 w-4" />
          Add User
        </button>

        {isLoading ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-5 py-10 text-center">
            <p className="text-sm font-semibold text-slate-800">Loading users...</p>
          </div>
        ) : users.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-5 py-10 text-center">
            <p className="text-sm font-semibold text-slate-800">No users yet</p>
            <p className="mt-1 text-sm text-slate-500">Add your first team member to get started.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {users.map((user) => (
              <article key={user.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm hover:shadow-md transition">
                {/* User Header with Image */}
                <div className="relative h-32 bg-gradient-to-r from-nova-cyan/20 to-nova-blue/20">
                  {user.profileImage && (
                    <img
                      src={user.profileImage}
                      alt={user.fullName}
                      className="h-full w-full object-cover"
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/20 to-transparent" />
                </div>

                {/* User Info */}
                <div className="space-y-3 p-4">
                  <div className="space-y-1">
                    <h4 className="text-sm font-semibold text-slate-900">{user.fullName}</h4>
                    <p className="text-xs text-slate-500 font-medium">{user.username}</p>
                  </div>

                  {/* Position */}
                  {user.position && (
                    <div className="flex items-center gap-2 text-xs text-slate-600">
                      <Shield className="h-3.5 w-3.5 text-nova-cyan" />
                      <span>{user.position}</span>
                    </div>
                  )}

                  {/* Email */}
                  <div className="flex items-center gap-2 text-xs text-slate-600">
                    <Mail className="h-3.5 w-3.5 text-slate-400" />
                    <span className="truncate">{user.email}</span>
                  </div>

                  {/* Address */}
                  {user.address && (
                    <div className="flex items-start gap-2 text-xs text-slate-600">
                      <MapPin className="h-3.5 w-3.5 text-slate-400 mt-0.5 flex-shrink-0" />
                      <span className="line-clamp-2">{user.address}</span>
                    </div>
                  )}

                  {/* Permissions */}
                  {user.permissions && user.permissions.length > 0 && (
                    <div className="space-y-1 border-t border-slate-100 pt-3">
                      <p className="text-xs font-medium text-slate-700">Access:</p>
                      <div className="flex flex-wrap gap-1">
                        {user.permissions
                          .filter((p) => p.checked)
                          .map((p) => (
                            <span
                              key={p.name}
                              className="inline-block rounded-full bg-nova-cyan/10 px-2 py-1 text-xs text-nova-blue font-medium border border-nova-cyan/30"
                            >
                              {p.name}
                            </span>
                          ))}
                      </div>
                    </div>
                  )}

                  {/* Actions */}
                  <div className="flex gap-2 border-t border-slate-100 pt-3">
                    <button
                      onClick={() => handleEdit(user)}
                      className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
                      title="Edit user"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Edit</span>
                    </button>

                    <button
                      onClick={() => handleDelete(user.id)}
                      className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-600 transition hover:bg-red-100"
                      title="Delete user"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Delete</span>
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      <CreateUserModal
        isOpen={isCreateOpen}
        isEditing={!!editingId}
        formData={formData}
        onFormChange={setFormData}
        onSubmit={editingId ? handleSaveEdit : handleAddUser}
        onCancel={handleCancel}
        error={error}
        isSubmitting={isSubmitting}
      />
    </div>
  );
}
