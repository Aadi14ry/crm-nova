'use client';

import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type ComponentType,
  type FormEvent,
  type ReactNode,
} from 'react';
import {
  Briefcase,
  Clock,
  FileText,
  Globe,
  Image,
  Link2,
  Palette,
  Plus,
  Sparkles,
  Trash2,
  User,
} from 'lucide-react';
import Template1 from '@/app/components/cv/template1';
import Template2 from '@/app/components/cv/template2';
import Template3 from '@/app/components/cv/template3';
import Template4 from '@/app/components/cv/template4';
import Template5 from '@/app/components/cv/template5';

type SectionKind = 'form' | 'cv' | 'website' | 'design';
type AiStatus = 'Pending' | 'Queued' | 'Ready';
type CvTemplateId = 'template1' | 'template2' | 'template3' | 'template4' | 'template5';

interface FormServiceItem {
  id: string;
  title: string;
}

interface CvServiceItem {
  id: string;
  title: string;
  templateId: CvTemplateId;
  profileImage: string;
  notes: string;
  aiSummaryStatus: AiStatus;
  aiAnswersStatus: AiStatus;
  aiProfileImageStatus: AiStatus;
}

interface PortfolioServiceItem {
  id: string;
  title: string;
  link: string;
  image: string;
  notes: string;
}

interface CvDraft {
  title: string;
  templateId: CvTemplateId;
  profileImage: string;
  notes: string;
}

interface PortfolioDraft {
  title: string;
  link: string;
  image: string;
  notes: string;
}

interface CvTemplateOption {
  id: CvTemplateId;
  name: string;
  description: string;
  component: ComponentType<any>;
}

const createId = () => `${Date.now()}-${Math.random().toString(16).slice(2)}`;

const normalizeUrl = (value: string) => {
  const trimmed = value.trim();
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed;
  }
  return `https://${trimmed}`;
};

const CV_TEMPLATES: CvTemplateOption[] = [
  {
    id: 'template1',
    name: 'Template 1 · Europass Classic',
    description: 'Balanced two-column profile with strong detail sections.',
    component: Template1,
  },
  {
    id: 'template2',
    name: 'Template 2 · Professional Grid',
    description: 'Modern layout suitable for international applications.',
    component: Template2,
  },
  {
    id: 'template3',
    name: 'Template 3 · Structured Timeline',
    description: 'Clear timeline flow for experience-heavy candidates.',
    component: Template3,
  },
  {
    id: 'template4',
    name: 'Template 4 · Minimal Corporate',
    description: 'Clean visual hierarchy focused on readability.',
    component: Template4,
  },
  {
    id: 'template5',
    name: 'Template 5 · Executive Profile',
    description: 'Premium presentation for senior-level profiles.',
    component: Template5,
  },
];

const CV_TEMPLATE_MAP: Record<CvTemplateId, CvTemplateOption> = {
  template1: CV_TEMPLATES[0],
  template2: CV_TEMPLATES[1],
  template3: CV_TEMPLATES[2],
  template4: CV_TEMPLATES[3],
  template5: CV_TEMPLATES[4],
};

const DEFAULT_FORM_ITEMS: FormServiceItem[] = [
  { id: 'form-1', title: 'Bagmati Loksewa 2026' },
  { id: 'form-2', title: 'Permanent Account Number (PAN)' },
  { id: 'form-3', title: 'National Identity Card (NID)' },
];

const DEFAULT_CV_ITEMS: CvServiceItem[] = [
  {
    id: 'cv-1',
    title: 'Rahul Sharma · Migration Profile',
    templateId: 'template1',
    profileImage: '/aaditya.png',
    notes:
      'Primary profile. AI will later generate summary, role-based answers, and tailored sections using stored candidate documents.',
    aiSummaryStatus: 'Pending',
    aiAnswersStatus: 'Pending',
    aiProfileImageStatus: 'Pending',
  },
];

const DEFAULT_WEBSITE_ITEMS: PortfolioServiceItem[] = [
  {
    id: 'website-1',
    title: 'NovaAxis Service Landing',
    link: 'https://example.com/novaaxis-service',
    image: '/website.png',
    notes:
      'Landing page concept with service highlights, trust indicators, and strong lead-capture structure.',
  },
];

const DEFAULT_DESIGN_ITEMS: PortfolioServiceItem[] = [
  {
    id: 'design-1',
    title: 'Campaign Visual Direction',
    link: 'https://www.figma.com/',
    image: '/office.jpg',
    notes:
      'Brand-oriented design reference with clean spacing, contrast focus, and presentation-ready visual tone.',
  },
];

const DEFAULT_CV_DRAFT: CvDraft = {
  title: '',
  templateId: 'template1',
  profileImage: '/aaditya.png',
  notes: '',
};

const DEFAULT_WEBSITE_DRAFT: PortfolioDraft = {
  title: '',
  link: '',
  image: '/website.png',
  notes: '',
};

const DEFAULT_DESIGN_DRAFT: PortfolioDraft = {
  title: '',
  link: '',
  image: '/office.jpg',
  notes: '',
};

const AI_STATUS_STYLE: Record<AiStatus, string> = {
  Pending: 'border-amber-200 bg-amber-50 text-amber-700',
  Queued: 'border-blue-200 bg-blue-50 text-blue-700',
  Ready: 'border-emerald-200 bg-emerald-50 text-emerald-700',
};

interface SectionFrameProps {
  icon: ComponentType<{ className?: string }>;
  title: string;
  description: string;
  itemCount: number;
  actionLabel: string;
  isComposerOpen: boolean;
  onToggleComposer: () => void;
  composer: ReactNode;
  children: ReactNode;
}

function SectionFrame({
  icon: Icon,
  title,
  description,
  itemCount,
  actionLabel,
  isComposerOpen,
  onToggleComposer,
  composer,
  children,
}: SectionFrameProps) {
  return (
    <section className="h-full overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <header className="flex flex-col gap-4 border-b border-slate-200 bg-gradient-to-r from-white via-slate-50 to-white p-5 sm:flex-row sm:items-start sm:justify-between sm:p-6">
        <div className="flex min-w-0 items-start gap-3">
          <span className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-nova-cyan/30 bg-nova-cyan/10 text-nova-blue">
            <Icon className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-slate-900 sm:text-lg">{title}</h3>
            <p className="mt-1 text-sm text-slate-600">{description}</p>
            <p className="mt-2 text-xs font-medium uppercase tracking-wider text-slate-500">{itemCount} records</p>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleComposer}
          className={`inline-flex items-center justify-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-semibold transition-colors ${
            isComposerOpen
              ? 'border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200'
              : 'border-nova-cyan/30 bg-nova-cyan/10 text-nova-blue hover:bg-nova-cyan/20'
          }`}
        >
          <Plus className="h-4 w-4" />
          {isComposerOpen ? 'Close Form' : actionLabel}
        </button>
      </header>

      {isComposerOpen ? composer : null}

      <div className="p-5 sm:p-6">{children}</div>
    </section>
  );
}

function EmptyState({ title, description }: { title: string; description: string }) {
  return (
    <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-5 py-10 text-center">
      <p className="text-sm font-semibold text-slate-800">{title}</p>
      <p className="mt-1 text-sm text-slate-500">{description}</p>
    </div>
  );
}

function StatusBadge({ label, status }: { label: string; status: AiStatus }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold ${AI_STATUS_STYLE[status]}`}>
      <Clock className="h-3 w-3" />
      {label}: {status}
    </span>
  );
}

function CVTemplatePreview({
  templateId,
  title,
  profileImage,
  notes,
  compact = false,
}: {
  templateId: CvTemplateId;
  title: string;
  profileImage: string;
  notes: string;
  compact?: boolean;
}) {
  const template = CV_TEMPLATE_MAP[templateId];
  const TemplateComponent = template.component;

  return (
    <div className={`overflow-hidden rounded-xl border border-slate-200 bg-white ${compact ? 'h-28' : 'h-44 sm:h-52'}`}>
      <div className={`origin-top-left ${compact ? 'scale-[0.16] w-[625%]' : 'scale-[0.22] w-[455%]'}`}>
        <TemplateComponent
          data={{
            name: title || 'Candidate Name',
            fullName: title || 'Candidate Name',
            profileImage,
            summary: notes || 'AI-generated summary placeholder will appear here after integration.',
          }}
        />
      </div>
    </div>
  );
}

function MediaServiceList({
  items,
  typeLabel,
  onDelete,
}: {
  items: PortfolioServiceItem[];
  typeLabel: 'Website' | 'Design';
  onDelete: (id: string) => void;
}) {
  if (items.length === 0) {
    return (
      <EmptyState
        title={`No ${typeLabel.toLowerCase()} records yet`}
        description={`Use Add ${typeLabel} to create a new entry with title, link, screenshot, and notes.`}
      />
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {items.map((item) => (
        <article key={item.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="relative h-40 overflow-hidden border-b border-slate-200 bg-slate-100">
            <img src={item.image} alt={item.title} className="h-full w-full object-cover transition-transform duration-300 hover:scale-[1.03]" />
          </div>

          <div className="space-y-3 p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h4 className="text-sm font-semibold text-slate-900 sm:text-base">{item.title}</h4>
                <p className="mt-1 text-xs font-medium uppercase tracking-wider text-slate-500">{typeLabel} entry</p>
              </div>
              <button
                type="button"
                onClick={() => onDelete(item.id)}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-600 transition-colors hover:bg-red-100"
                title={`Delete ${typeLabel.toLowerCase()} item`}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>

            <a
              href={item.link}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-nova-blue hover:text-nova-cyan"
            >
              <Link2 className="h-4 w-4" />
              <span className="break-all">{item.link}</span>
            </a>

            <p className="text-sm text-slate-600">{item.notes || 'No notes provided.'}</p>
          </div>
        </article>
      ))}
    </div>
  );
}

export function ServicesList() {
  const [activeComposer, setActiveComposer] = useState<SectionKind | null>(null);
  const [formItems, setFormItems] = useState<FormServiceItem[]>(DEFAULT_FORM_ITEMS);
  const [cvItems, setCvItems] = useState<CvServiceItem[]>(DEFAULT_CV_ITEMS);
  const [websiteItems, setWebsiteItems] = useState<PortfolioServiceItem[]>(DEFAULT_WEBSITE_ITEMS);
  const [designItems, setDesignItems] = useState<PortfolioServiceItem[]>(DEFAULT_DESIGN_ITEMS);

  const [formTitle, setFormTitle] = useState('');
  const [cvDraft, setCvDraft] = useState<CvDraft>({ ...DEFAULT_CV_DRAFT });
  const [websiteDraft, setWebsiteDraft] = useState<PortfolioDraft>({ ...DEFAULT_WEBSITE_DRAFT });
  const [designDraft, setDesignDraft] = useState<PortfolioDraft>({ ...DEFAULT_DESIGN_DRAFT });

  const uploadedObjectUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    return () => {
      uploadedObjectUrlsRef.current.forEach((url) => {
        URL.revokeObjectURL(url);
      });
    };
  }, []);

  const inputClassName =
    'w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none transition focus:border-nova-cyan focus:ring-2 focus:ring-nova-cyan/20';
  const textareaClassName =
    'w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none transition focus:border-nova-cyan focus:ring-2 focus:ring-nova-cyan/20';

  const toggleComposer = (section: SectionKind) => {
    setActiveComposer((current) => (current === section ? null : section));
  };

  const resetCvDraft = () => setCvDraft({ ...DEFAULT_CV_DRAFT });
  const resetWebsiteDraft = () => setWebsiteDraft({ ...DEFAULT_WEBSITE_DRAFT });
  const resetDesignDraft = () => setDesignDraft({ ...DEFAULT_DESIGN_DRAFT });

  const handleLocalImageUpload = (
    event: ChangeEvent<HTMLInputElement>,
    onChangeImage: (image: string) => void,
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const objectUrl = URL.createObjectURL(file);
    uploadedObjectUrlsRef.current.push(objectUrl);
    onChangeImage(objectUrl);
    event.target.value = '';
  };

  const handleAddFormItem = (event: FormEvent) => {
    event.preventDefault();
    const title = formTitle.trim();
    if (!title) return;

    setFormItems((previous) => [{ id: createId(), title }, ...previous]);
    setFormTitle('');
    setActiveComposer(null);
  };

  const handleAddCvItem = (event: FormEvent) => {
    event.preventDefault();
    const title = cvDraft.title.trim();
    if (!title) return;

    setCvItems((previous) => [
      {
        id: createId(),
        title,
        templateId: cvDraft.templateId,
        profileImage: cvDraft.profileImage,
        notes: cvDraft.notes.trim(),
        aiSummaryStatus: 'Pending',
        aiAnswersStatus: 'Pending',
        aiProfileImageStatus: 'Pending',
      },
      ...previous,
    ]);

    resetCvDraft();
    setActiveComposer(null);
  };

  const handleAddWebsiteItem = (event: FormEvent) => {
    event.preventDefault();
    const title = websiteDraft.title.trim();
    const link = websiteDraft.link.trim();
    if (!title || !link) return;

    setWebsiteItems((previous) => [
      {
        id: createId(),
        title,
        link: normalizeUrl(link),
        image: websiteDraft.image,
        notes: websiteDraft.notes.trim(),
      },
      ...previous,
    ]);

    resetWebsiteDraft();
    setActiveComposer(null);
  };

  const handleAddDesignItem = (event: FormEvent) => {
    event.preventDefault();
    const title = designDraft.title.trim();
    const link = designDraft.link.trim();
    if (!title || !link) return;

    setDesignItems((previous) => [
      {
        id: createId(),
        title,
        link: normalizeUrl(link),
        image: designDraft.image,
        notes: designDraft.notes.trim(),
      },
      ...previous,
    ]);

    resetDesignDraft();
    setActiveComposer(null);
  };

  return (
    <div className="w-full space-y-6">
      <section className="rounded-2xl border border-nova-cyan/20 bg-gradient-to-r from-white via-white to-nova-cyan/10 p-5 sm:p-6">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-nova-cyan">NovaAxis Service Studio</p>
        <h2 className="mt-2 text-xl font-semibold text-nova-navy sm:text-2xl">Forms, CV Profiles, Websites, and Design Assets</h2>
        <p className="mt-2 max-w-3xl text-sm text-slate-600">
          Manage all four service categories with clear add forms, branded cards, and responsive layout. CV records are prepared for future
          AI-powered profile writing and auto-filled candidate responses.
        </p>
      </section>

      <div className="grid grid-cols-1 gap-6 2xl:grid-cols-2">
        <SectionFrame
          icon={FileText}
          title="Form Services"
          description="Add and maintain manual form services. This section stores title-only entries exactly as required."
          itemCount={formItems.length}
          actionLabel="Add Form"
          isComposerOpen={activeComposer === 'form'}
          onToggleComposer={() => toggleComposer('form')}
          composer={
            <form
              onSubmit={handleAddFormItem}
              className="space-y-4 border-b border-slate-200 bg-slate-50/70 px-5 py-5 sm:px-6 sm:py-6"
            >
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">Form title</label>
                <input
                  type="text"
                  value={formTitle}
                  onChange={(event) => setFormTitle(event.target.value)}
                  placeholder="Example: Passport Renewal Assistance"
                  className={inputClassName}
                  required
                />
              </div>

              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setActiveComposer(null);
                    setFormTitle('');
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-nova-cyan px-4 py-2 text-sm font-semibold text-white transition hover:bg-nova-blue"
                >
                  Add Form Service
                </button>
              </div>
            </form>
          }
        >
          {formItems.length === 0 ? (
            <EmptyState title="No form services yet" description="Add your first form service title to start building the list." />
          ) : (
            <ul className="space-y-2.5">
              {formItems.map((item, index) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3.5 py-3 shadow-sm"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-nova-cyan/10 text-xs font-semibold text-nova-blue">
                      {index + 1}
                    </span>
                    <span className="truncate text-sm font-medium text-slate-800">{item.title}</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setFormItems((previous) => previous.filter((existing) => existing.id !== item.id))}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-600 transition hover:bg-red-100"
                    title="Delete form service"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </SectionFrame>

        <SectionFrame
          icon={Briefcase}
          title="CV Profiles"
          description="Select a CV template from components/cv, upload profile image, add notes, and keep AI placeholder statuses ready."
          itemCount={cvItems.length}
          actionLabel="Add CV"
          isComposerOpen={activeComposer === 'cv'}
          onToggleComposer={() => toggleComposer('cv')}
          composer={
            <form
              onSubmit={handleAddCvItem}
              className="space-y-5 border-b border-slate-200 bg-slate-50/70 px-5 py-5 sm:px-6 sm:py-6"
            >
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">CV title</label>
                  <input
                    type="text"
                    value={cvDraft.title}
                    onChange={(event) => setCvDraft((previous) => ({ ...previous, title: event.target.value }))}
                    placeholder="Example: Priya Rai · Canada Skilled Worker"
                    className={inputClassName}
                    required
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">Profile image</label>
                  <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white p-3">
                    <img
                      src={cvDraft.profileImage}
                      alt="CV profile preview"
                      className="h-12 w-12 rounded-full border border-slate-200 object-cover"
                    />

                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100">
                      <Image className="h-4 w-4" />
                      Upload profile image
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(event) =>
                          handleLocalImageUpload(event, (image) => setCvDraft((previous) => ({ ...previous, profileImage: image })))
                        }
                      />
                    </label>
                  </div>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">Notes for AI generation (placeholder)</label>
                <textarea
                  value={cvDraft.notes}
                  onChange={(event) => setCvDraft((previous) => ({ ...previous, notes: event.target.value }))}
                  rows={3}
                  placeholder="Example: Focus on hospitality experience and German language pathway."
                  className={textareaClassName}
                />
              </div>

              <div>
                <p className="text-sm font-semibold text-slate-900">Choose CV template</p>
                <p className="mt-1 text-xs text-slate-500">
                  Template list is directly loaded from <span className="font-semibold">components/cv</span> and attached to this profile.
                </p>

                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {CV_TEMPLATES.map((template) => {
                    const isActive = cvDraft.templateId === template.id;

                    return (
                      <button
                        key={template.id}
                        type="button"
                        onClick={() => setCvDraft((previous) => ({ ...previous, templateId: template.id }))}
                        className={`rounded-xl border p-3 text-left transition ${
                          isActive
                            ? 'border-nova-cyan bg-nova-cyan/5 ring-1 ring-nova-cyan/40'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <p className="text-sm font-semibold text-slate-900">{template.name}</p>
                        <p className="mt-1 text-xs text-slate-500">{template.description}</p>
                        <div className="mt-3">
                          <CVTemplatePreview
                            templateId={template.id}
                            title={cvDraft.title}
                            profileImage={cvDraft.profileImage}
                            notes={cvDraft.notes}
                            compact
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-700">AI workflow placeholder status</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <StatusBadge label="Summary" status="Pending" />
                  <StatusBadge label="Answers" status="Pending" />
                  <StatusBadge label="Profile Image Match" status="Pending" />
                </div>
              </div>

              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setActiveComposer(null);
                    resetCvDraft();
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 rounded-lg bg-nova-cyan px-4 py-2 text-sm font-semibold text-white transition hover:bg-nova-blue"
                >
                  <Sparkles className="h-4 w-4" />
                  Add CV Profile
                </button>
              </div>
            </form>
          }
        >
          {cvItems.length === 0 ? (
            <EmptyState
              title="No CV profiles yet"
              description="Add a CV profile with title, template, profile image, and notes to prepare for AI integration."
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {cvItems.map((item) => {
                const selectedTemplate = CV_TEMPLATE_MAP[item.templateId];

                return (
                  <article key={item.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                    <div className="flex items-start justify-between gap-3 border-b border-slate-200 p-4">
                      <div className="flex min-w-0 items-start gap-3">
                        <img
                          src={item.profileImage}
                          alt={item.title}
                          className="h-12 w-12 shrink-0 rounded-full border border-slate-200 object-cover"
                        />
                        <div className="min-w-0">
                          <h4 className="truncate text-sm font-semibold text-slate-900 sm:text-base">{item.title}</h4>
                          <p className="mt-1 text-xs text-slate-500">{selectedTemplate.name}</p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setCvItems((previous) => previous.filter((existing) => existing.id !== item.id))}
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-600 transition hover:bg-red-100"
                        title="Delete CV profile"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="space-y-3 p-4">
                      <CVTemplatePreview
                        templateId={item.templateId}
                        title={item.title}
                        profileImage={item.profileImage}
                        notes={item.notes}
                      />

                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                        <p className="text-xs font-semibold uppercase tracking-wider text-slate-700">Notes</p>
                        <p className="mt-1 text-sm text-slate-600">
                          {item.notes || 'AI will later populate profile-specific CV details based on stored client information.'}
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <StatusBadge label="Summary" status={item.aiSummaryStatus} />
                        <StatusBadge label="Answers" status={item.aiAnswersStatus} />
                        <StatusBadge label="Profile Image Match" status={item.aiProfileImageStatus} />
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </SectionFrame>

        <SectionFrame
          icon={Globe}
          title="Website Showcase"
          description="Add website title, live link, landing screenshot, and notes. Cards are image-first with clear metadata."
          itemCount={websiteItems.length}
          actionLabel="Add Website"
          isComposerOpen={activeComposer === 'website'}
          onToggleComposer={() => toggleComposer('website')}
          composer={
            <form
              onSubmit={handleAddWebsiteItem}
              className="space-y-4 border-b border-slate-200 bg-slate-50/70 px-5 py-5 sm:px-6 sm:py-6"
            >
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">Website title</label>
                  <input
                    type="text"
                    value={websiteDraft.title}
                    onChange={(event) => setWebsiteDraft((previous) => ({ ...previous, title: event.target.value }))}
                    placeholder="Example: Visa Service Marketing Site"
                    className={inputClassName}
                    required
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">Website link</label>
                  <input
                    type="url"
                    value={websiteDraft.link}
                    onChange={(event) => setWebsiteDraft((previous) => ({ ...previous, link: event.target.value }))}
                    placeholder="https://example.com"
                    className={inputClassName}
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-[190px,1fr]">
                <div>
                  <p className="mb-1.5 block text-sm font-medium text-slate-700">Landing screenshot</p>
                  <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
                    <img src={websiteDraft.image} alt="Website draft preview" className="h-28 w-full object-cover" />
                  </div>
                  <label className="mt-2 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100">
                    <Image className="h-4 w-4" />
                    Upload screenshot
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(event) =>
                        handleLocalImageUpload(event, (image) => setWebsiteDraft((previous) => ({ ...previous, image })))
                      }
                    />
                  </label>
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">Notes</label>
                  <textarea
                    value={websiteDraft.notes}
                    onChange={(event) => setWebsiteDraft((previous) => ({ ...previous, notes: event.target.value }))}
                    rows={5}
                    placeholder="Add context such as stack, audience, objective, and delivered features."
                    className={textareaClassName}
                  />
                </div>
              </div>

              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setActiveComposer(null);
                    resetWebsiteDraft();
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-nova-cyan px-4 py-2 text-sm font-semibold text-white transition hover:bg-nova-blue"
                >
                  Add Website
                </button>
              </div>
            </form>
          }
        >
          <MediaServiceList
            items={websiteItems}
            typeLabel="Website"
            onDelete={(id) => setWebsiteItems((previous) => previous.filter((item) => item.id !== id))}
          />
        </SectionFrame>

        <SectionFrame
          icon={Palette}
          title="Design Showcase"
          description="Add design title, design link, landing screenshot, and notes in a clean visual portfolio format."
          itemCount={designItems.length}
          actionLabel="Add Design"
          isComposerOpen={activeComposer === 'design'}
          onToggleComposer={() => toggleComposer('design')}
          composer={
            <form
              onSubmit={handleAddDesignItem}
              className="space-y-4 border-b border-slate-200 bg-slate-50/70 px-5 py-5 sm:px-6 sm:py-6"
            >
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">Design title</label>
                  <input
                    type="text"
                    value={designDraft.title}
                    onChange={(event) => setDesignDraft((previous) => ({ ...previous, title: event.target.value }))}
                    placeholder="Example: Canva Campaign Banner Set"
                    className={inputClassName}
                    required
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">Design link</label>
                  <input
                    type="url"
                    value={designDraft.link}
                    onChange={(event) => setDesignDraft((previous) => ({ ...previous, link: event.target.value }))}
                    placeholder="https://www.figma.com/file/..."
                    className={inputClassName}
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-[190px,1fr]">
                <div>
                  <p className="mb-1.5 block text-sm font-medium text-slate-700">Landing screenshot</p>
                  <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
                    <img src={designDraft.image} alt="Design draft preview" className="h-28 w-full object-cover" />
                  </div>
                  <label className="mt-2 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100">
                    <Image className="h-4 w-4" />
                    Upload screenshot
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(event) =>
                        handleLocalImageUpload(event, (image) => setDesignDraft((previous) => ({ ...previous, image })))
                      }
                    />
                  </label>
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">Notes</label>
                  <textarea
                    value={designDraft.notes}
                    onChange={(event) => setDesignDraft((previous) => ({ ...previous, notes: event.target.value }))}
                    rows={5}
                    placeholder="Add details such as concept intent, brand direction, and client objective."
                    className={textareaClassName}
                  />
                </div>
              </div>

              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setActiveComposer(null);
                    resetDesignDraft();
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-nova-cyan px-4 py-2 text-sm font-semibold text-white transition hover:bg-nova-blue"
                >
                  Add Design
                </button>
              </div>
            </form>
          }
        >
          <MediaServiceList
            items={designItems}
            typeLabel="Design"
            onDelete={(id) => setDesignItems((previous) => previous.filter((item) => item.id !== id))}
          />
        </SectionFrame>
      </div>

      <section className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 text-sm text-slate-600">
        <div className="flex items-start gap-2">
          <User className="mt-0.5 h-4 w-4 shrink-0 text-nova-blue" />
          <p>
            CV records are frontend-ready for future AI integration. Later, each profile can be enriched automatically using client documents,
            candidate information, and profile image matching workflows.
          </p>
        </div>
      </section>
    </div>
  );
}
