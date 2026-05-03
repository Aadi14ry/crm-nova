'use client';

import { useState, useEffect } from 'react';
import { X } from 'lucide-react';

type PromptSection = 'all' | 'services' | 'images' | 'information' | 'settings';

interface AssignPromptModalProps {
  isOpen: boolean;
  promptName: string;
  currentAssignments: PromptSection[];
  onAssign: (sections: PromptSection[]) => void;
  onClose: () => void;
}

const SECTIONS: { value: PromptSection; label: string; description: string }[] = [
  {
    value: 'all',
    label: 'All Sections',
    description: 'Apply this prompt to the entire page',
  },
  {
    value: 'services',
    label: 'Services Section',
    description: 'Forms, CV profiles, websites, and design assets',
  },
  {
    value: 'images',
    label: 'Images Section',
    description: 'Image processing and recognition',
  },
  {
    value: 'information',
    label: 'Information Section',
    description: 'Client profile and personal details',
  },
  {
    value: 'settings',
    label: 'Settings Section',
    description: 'Business configuration and preferences',
  },
];

export function AssignPromptModal({
  isOpen,
  promptName,
  currentAssignments,
  onAssign,
  onClose,
}: AssignPromptModalProps) {
  const [selections, setSelections] = useState<PromptSection[]>(currentAssignments);

  useEffect(() => {
    if (isOpen) {
      setSelections(currentAssignments);
    }
  }, [isOpen, currentAssignments]);

  if (!isOpen) return null;

  const handleToggle = (section: PromptSection) => {
    if (section === 'all') {
      if (selections.includes('all')) {
        setSelections([]);
      } else {
        setSelections(['all']);
      }
    } else {
      let newSelections = selections.filter((s) => s !== 'all');

      if (newSelections.includes(section)) {
        newSelections = newSelections.filter((s) => s !== section);
      } else {
        newSelections = [...newSelections, section];
      }

      setSelections(newSelections);
    }
  };

  const handleSave = () => {
    onAssign(selections);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-xl">
        {/* Header */}
        <div className="border-b border-slate-200 px-6 py-4 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Assign Prompt</h2>
            <p className="mt-1 text-sm text-slate-600">"{promptName}"</p>
          </div>
          <button
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50"
            title="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Content */}
        <div className="space-y-3 px-6 py-5">
          <p className="text-sm text-slate-700 font-medium">Select sections where this prompt should be applied:</p>

          <div className="space-y-2">
            {SECTIONS.map((section) => (
              <label
                key={section.value}
                className="flex items-start gap-3 rounded-lg border border-slate-200 p-3 cursor-pointer transition hover:bg-slate-50"
              >
                <input
                  type="checkbox"
                  checked={selections.includes(section.value)}
                  onChange={() => handleToggle(section.value)}
                  disabled={section.value !== 'all' && selections.includes('all')}
                  className="mt-1 h-4 w-4 rounded border-slate-300 text-nova-cyan focus:ring-nova-cyan disabled:opacity-50 disabled:cursor-not-allowed"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-slate-900">{section.label}</p>
                  <p className="text-xs text-slate-500">{section.description}</p>
                </div>
              </label>
            ))}
          </div>

          {selections.includes('all') && (
            <div className="rounded-lg bg-nova-cyan/10 border border-nova-cyan/30 p-3">
              <p className="text-xs text-nova-blue font-medium">
                ℹ️ "All Sections" is selected. This prompt will override individual section assignments.
              </p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-slate-200 flex gap-2 px-6 py-4">
          <button
            onClick={onClose}
            className="flex-1 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            className="flex-1 rounded-lg bg-nova-cyan px-4 py-2 text-sm font-semibold text-white transition hover:bg-nova-blue"
          >
            Assign Prompt
          </button>
        </div>
      </div>
    </div>
  );
}
