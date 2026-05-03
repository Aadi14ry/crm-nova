'use client';

import { useState, useEffect } from 'react';
import { Plus, Trash2, Copy, Edit2, LinkIcon } from 'lucide-react';
import { AssignPromptModal } from './assign-prompt-modal';
import { CreatePromptModal } from './create-prompt-modal';

type PromptSection = 'all' | 'services' | 'images' | 'information' | 'settings';

interface Prompt {
  id: string;
  name: string;
  content: string;
  createdAt: string;
  assignments: PromptSection[];
}

const DEFAULT_PROMPTS: Prompt[] = [];

export function PromptsWorkspace() {
  const [prompts, setPrompts] = useState<Prompt[]>([]);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [assigningId, setAssigningId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [formData, setFormData] = useState({
    name: '',
    category: '',
    content: '',
  });

  const assigningPrompt = prompts.find((p) => p.id === assigningId);

  // Load prompts from API on mount
  useEffect(() => {
    loadPrompts();
  }, []);

  const loadPrompts = async () => {
    try {
      setIsLoading(true);
      const response = await fetch('/api/prompts');
      if (response.ok) {
        const data = await response.json();
        setPrompts(data.prompts || []);
      }
    } catch (error) {
      console.error('Error loading prompts:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleAddPrompt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.content.trim()) return;

    try {
      const response = await fetch('/api/prompts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: formData.name,
          content: formData.content,
        }),
      });

      if (response.ok) {
        setFormData({ name: '', category: '', content: '' });
        setIsCreateOpen(false);
        await loadPrompts();
      }
    } catch (error) {
      console.error('Error creating prompt:', error);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const response = await fetch(`/api/prompts/${id}`, {
        method: 'DELETE',
      });

      if (response.ok) {
        await loadPrompts();
      }
    } catch (error) {
      console.error('Error deleting prompt:', error);
    }
  };

  const handleCopy = (content: string) => {
    navigator.clipboard.writeText(content);
  };

  const handleEdit = (prompt: Prompt) => {
    setFormData({
      name: prompt.name,
      category: '',
      content: prompt.content,
    });
    setEditingId(prompt.id);
    setIsCreateOpen(true);
  };

  const handleAssign = async (sections: PromptSection[]) => {
    if (!assigningId) return;

    try {
      const response = await fetch(`/api/prompts/${assigningId}/assign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sections }),
      });

      if (response.ok) {
        await loadPrompts();
        setAssigningId(null);
      }
    } catch (error) {
      console.error('Error assigning prompt:', error);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingId || !formData.name.trim() || !formData.content.trim()) return;

    try {
      const response = await fetch(`/api/prompts/${editingId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: formData.name,
          content: formData.content,
        }),
      });

      if (response.ok) {
        setFormData({ name: '', category: '', content: '' });
        setEditingId(null);
        setIsCreateOpen(false);
        await loadPrompts();
      }
    } catch (error) {
      console.error('Error updating prompt:', error);
    }
  };

  const handleCancel = () => {
    setFormData({ name: '', category: '', content: '' });
    setEditingId(null);
    setIsCreateOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="rounded-2xl border border-nova-cyan/20 bg-gradient-to-r from-white via-white to-nova-cyan/10 p-5 sm:p-6">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-nova-cyan">Prompt Management</p>
        <h2 className="mt-2 text-xl font-semibold text-nova-navy sm:text-2xl">AI Prompts & Templates</h2>
        <p className="mt-2 max-w-3xl text-sm text-slate-600">
          Create, manage, and organize prompts for AI extraction, CV generation, and other AI-powered tasks.
        </p>
      </section>

      {/* Prompts List */}
      <div className="space-y-4">
        <button
          onClick={() => setIsCreateOpen(true)}
          className="inline-flex items-center gap-2 rounded-lg border border-nova-cyan/30 bg-nova-cyan/10 px-3.5 py-2 text-sm font-semibold text-nova-blue transition hover:bg-nova-cyan/20"
        >
          <Plus className="h-4 w-4" />
          New Prompt
        </button>

        {isLoading ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-5 py-10 text-center">
            <p className="text-sm font-semibold text-slate-800">Loading prompts...</p>
          </div>
        ) : prompts.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-5 py-10 text-center">
            <p className="text-sm font-semibold text-slate-800">No prompts yet</p>
            <p className="mt-1 text-sm text-slate-500">Create your first prompt to get started.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {prompts.map((prompt) => (
              <article key={prompt.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                <div className="border-b border-slate-200 bg-gradient-to-r from-slate-50 to-white p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h4 className="truncate text-sm font-semibold text-slate-900 sm:text-base">{prompt.name}</h4>
                    </div>
                    {prompt.assignments.length > 0 && (
                      <div className="shrink-0 rounded-lg bg-nova-cyan/10 border border-nova-cyan/30 px-2 py-1">
                        <p className="text-xs text-nova-blue font-medium whitespace-nowrap">
                          {prompt.assignments.map((s) => s.charAt(0).toUpperCase() + s.slice(1)).join(', ')}
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                <div className="space-y-3 p-4">
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 prose prose-sm max-w-none [&_p]:my-0 [&_ul]:my-0 [&_ol]:my-0 [&_li]:my-0 [&_h1]:my-0 [&_h2]:my-0 [&_h3]:my-0 line-clamp-3">
                    <div dangerouslySetInnerHTML={{ __html: prompt.content }} className="text-sm text-slate-700" />
                  </div>

                  <p className="text-xs text-slate-500">Created: {prompt.createdAt}</p>

                  <div className="flex flex-col gap-2">
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleCopy(prompt.content)}
                        className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
                        title="Copy prompt"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Copy</span>
                      </button>

                      <button
                        onClick={() => handleEdit(prompt)}
                        className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
                        title="Edit prompt"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Edit</span>
                      </button>

                      <button
                        onClick={() => handleDelete(prompt.id)}
                        className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-600 transition hover:bg-red-100"
                        title="Delete prompt"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Delete</span>
                      </button>
                    </div>

                    <button
                      onClick={() => setAssigningId(prompt.id)}
                      className="flex items-center justify-center gap-2 rounded-lg border border-nova-cyan/30 bg-nova-cyan/10 px-3 py-2 text-xs font-medium text-nova-blue transition hover:bg-nova-cyan/20"
                      title="Assign prompt to sections"
                    >
                      <LinkIcon className="h-3.5 w-3.5" />
                      <span>Assign</span>
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      <AssignPromptModal
        isOpen={!!assigningPrompt}
        promptName={assigningPrompt?.name || ''}
        currentAssignments={assigningPrompt?.assignments || []}
        onAssign={handleAssign}
        onClose={() => setAssigningId(null)}
      />

      <CreatePromptModal
        isOpen={isCreateOpen}
        isEditing={!!editingId}
        formData={formData}
        onFormChange={setFormData}
        onSubmit={editingId ? handleSaveEdit : handleAddPrompt}
        onCancel={handleCancel}
      />
    </div>
  );
}
