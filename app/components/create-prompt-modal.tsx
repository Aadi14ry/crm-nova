'use client';

import { X } from 'lucide-react';
import { RichTextEditor } from './rich-text-editor';

interface CreatePromptModalProps {
  isOpen: boolean;
  isEditing: boolean;
  formData: {
    name: string;
    category: string;
    content: string;
  };
  onFormChange: (data: { name: string; category: string; content: string }) => void;
  onSubmit: (e: React.FormEvent) => void;
  onCancel: () => void;
}

export function CreatePromptModal({
  isOpen,
  isEditing,
  formData,
  onFormChange,
  onSubmit,
  onCancel,
}: CreatePromptModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
      <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white shadow-xl max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="sticky top-0 z-10 border-b border-slate-200 bg-white px-6 py-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-900">
            {isEditing ? 'Edit Prompt' : 'Create New Prompt'}
          </h2>
          <button
            onClick={onCancel}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50"
            title="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={onSubmit} className="space-y-5 p-6">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">Prompt Name</label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) => onFormChange({ ...formData, name: e.target.value })}
              placeholder="e.g., Client Profile Extraction"
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none transition focus:border-nova-cyan focus:ring-2 focus:ring-nova-cyan/20"
              required
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">Prompt Content</label>
            <RichTextEditor
              value={formData.content}
              onChange={(value) => onFormChange({ ...formData, content: value })}
            />
          </div>

          <div className="flex gap-2 pt-4">
            <button
              type="submit"
              className="flex-1 rounded-lg bg-nova-cyan px-4 py-2 text-sm font-semibold text-white transition hover:bg-nova-blue"
            >
              {isEditing ? 'Save Changes' : 'Create Prompt'}
            </button>
            <button
              type="button"
              onClick={onCancel}
              className="flex-1 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
