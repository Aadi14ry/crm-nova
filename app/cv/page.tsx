'use client';

import { useState } from 'react';
import Template1 from '@/app/components/cv/template1';
import Template2 from '@/app/components/cv/template2';
import Template3 from '@/app/components/cv/template3';
import Template4 from '@/app/components/cv/template4';
import Template5 from '@/app/components/cv/template5';
import { Sidebar } from '@/app/components/sidebar';
import { usePathname } from 'next/navigation';

export default function CVPage() {
  const [activeTemplate, setActiveTemplate] = useState<1 | 2 | 3 | 4 | 5>(2);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const pathname = usePathname();

  const templates = [
    { id: 1, name: 'Template 1' },
    { id: 2, name: 'Template 2' },
    { id: 3, name: 'Template 3' },
    { id: 4, name: 'Template 4' },
    { id: 5, name: 'Template 5' },
  ];

  return (
    <div className="min-h-screen flex">
      {/* Sidebar */}
      <Sidebar 
        pathname={pathname} 
        isOpen={sidebarOpen} 
        isCollapsed={false}
        onClose={() => setSidebarOpen(false)}
      />

      {/* Main Content */}
      <div className="flex-1 bg-gray-100">
        {/* Top Navigation */}
        <div className="bg-white shadow-sm p-4 sticky top-0 z-10">
          <div className="max-w-6xl mx-auto flex gap-4">
            {templates.map((template) => (
              <button
                key={template.id}
                onClick={() => setActiveTemplate(template.id as 1 | 2 | 3 | 4 | 5)}
                className={`px-6 py-2 rounded font-medium transition ${
                  activeTemplate === template.id
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                }`}
              >
                {template.name}
              </button>
            ))}
          </div>
        </div>

        {/* Template Display */}
        <div className="py-8">
          {activeTemplate === 1 ? <Template1 /> : activeTemplate === 2 ? <Template2 /> : activeTemplate === 3 ? <Template3 /> : activeTemplate === 4 ? <Template4 /> : <Template5 />}
        </div>
      </div>
    </div>
  );
}
