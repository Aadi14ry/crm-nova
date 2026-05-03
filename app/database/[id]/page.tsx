'use client';

import { useState, use, useEffect, useCallback, type ReactNode } from 'react';
import {
  ChevronLeft,
  Image,
  FileText,
  Briefcase,
  Settings,
  Mail,
  Phone,
  MapPin,
  Copy,
  Check,
  Pencil,
  RefreshCw,
  MoreVertical,
  X,
  Loader2,
} from 'lucide-react';
import Link from 'next/link';
import { DashboardShell } from '@/app/components/dashboard-shell';
import { ServicesList } from '@/app/database/components/services';
import { ImageEditor } from '@/app/database/components/imageeditor';

const TABS = [
  { id: 'all', label: 'All', icon: null },
  { id: 'images', label: 'Images', icon: Image },
  { id: 'informations', label: 'Informations', icon: FileText },
  { id: 'services', label: 'Services', icon: Briefcase },
  { id: 'settings', label: 'Settings', icon: Settings },
];

// Static sample client data
const SAMPLE_CLIENT = {
  name: 'Aaditya Chaudhary',
  fullName: 'Aaditya Chaudhary',
  email: 'aadi14ry@gmail.com',
  phone: '9864062605',
  contactNumber: '+9779864062605',
  address: 'Bara',
  companyName: 'Websurfer',
  projectDetails: 'sdewfbeswkfbjewkfkewjfewbk',
  fatherName: 'Rajindra Chaudhary',
  motherName: 'Surswati devi Chaudhary',
  firstName: 'Aaditya',
  middleName: 'Kumar',
  lastName: 'Chaudhary',
  password: 'Nepal@1234',
  service: 'Visa Preparation',
  profileStatus: 'In Progress',
  paymentStatus: 'Done',
  applied: 'Yes',
  // Additional English Fields
  dateOfBirth: '1995-05-15',
  gender: 'Male',
  nationality: 'Nepali',
  bloodType: 'O+',
  maritalStatus: 'Single',
  educationalQualification: 'Bachelor of Technology',
  college: 'Institute of Engineering, Tribhuvan University',
  passingYear: '2018',
  gpaPercentage: '3.5/4.0',
  workExperience: '5 years',
  workingOrganization: 'Websurfer IT Solutions',
  position: 'Senior Software Engineer',
  salary: '150,000 NPR',
  skills: 'React, Next.js, TypeScript, Tailwind CSS',
  languagesKnown: 'English, Nepali, Hindi',
  references: 'Manager at Websurfer',
  citizenshipNumber: '05-999-123456',
  permanentAddress: 'Kathmandu, Nepal',
  temporaryAddress: 'Lalitpur, Nepal',
  emergencyContact: '+977-9841234567',
  postingPreference: 'Kathmandu or Lalitpur',
  healthStatus: 'Excellent',
  // Additional Nepali Fields
  पहिलो_नाम: 'आदित्य',
  बीचको_नाम: 'कुमार',
  थर: 'चौधरी',
  ईमेल_नेपाली: 'aadi14ry@gmail.com',
  मोबाइल_नम्बर_नेपाली: '9864062605',
  जन्म_मिति: '२०५२-०२-०२',
  लिङ्ग: 'पुरुष',
  नागरिकता: 'नेपाली',
  रक्त_समुह: 'ओ+',
  वैवाहिक_स्थिति: 'अविवाहित',
  शैक्षिक_योग्यता: 'प्रविधि स्नातक',
  कलेज: 'इञ्जिनियरिङ् संस्थान, त्रिभुवन विश्वविद्यालय',
  उत्तीर्ण_वर्ष: '२०७५',
  जीपीए_प्रतिशत: '३.५/४.०',
  कार्य_अनुभव: '५ वर्ष',
  कार्यरत_संस्था: 'Websurfer आईटी समाधान',
  पद: 'वरिष्ठ सफ्टवेयर इञ्जिनियर',
  तनख्वाह: '१,५०,००० रुपेया',
  कौशल: 'React, Next.js, TypeScript, Tailwind CSS',
  ज्ञात_भाषा: 'अंग्रेजी, नेपाली, हिन्दी',
  संदर्भ: 'Websurfer मा प्रबन्धक',
  नागरिकता_नम्बर: '०५-९९९-१२३४५६',
  स्थायी_ठेगाना: 'काठमाडौं, नेपाल',
  अस्थायी_ठेगाना: 'ललितपुर, नेपाल',
  आपतकालीन_सम्पर्क: '+९७७-९८४१२३४५६७',
  पदको_वरीयता: 'काठमाडौं वा ललितपुर',
  स्वास्थ्य_स्थिति: 'उत्कृष्ट',
};

const PROFILE_STATUS_OPTIONS = ['Progress', 'Ready'] as const;
const YES_NO_STATUS_OPTIONS = ['Yes', 'No'] as const;

type ProfileStatus = (typeof PROFILE_STATUS_OPTIONS)[number];
type YesNoStatus = (typeof YES_NO_STATUS_OPTIONS)[number];

interface ClientImageDescriptor {
  sourceMessageId: string;
  sourcePhoneE164: string;
  sourceUrl: string;
}

interface HeaderStatusesResponse {
  statuses?: {
    profileStatus?: ProfileStatus;
    paymentStatus?: YesNoStatus;
    appliedStatus?: YesNoStatus;
  };
}

interface ClientImagesLoadResult {
  images: string[];
  descriptors: ClientImageDescriptor[];
}

interface InformationTemplate {
  id: string;
  phoneE164: string;
  slug: string;
  name: string;
  prompt: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

interface InformationTemplatesResponse {
  templates?: InformationTemplate[];
}

interface InformationNote {
  phoneE164: string;
  templateId: string;
  content: string;
  updatedAt: string;
}

interface InformationNoteResponse {
  note?: InformationNote;
}

interface ExtractGeminiResponse {
  note?: InformationNote;
  extracted?: string;
  meta?: {
    provider?: string;
    model?: string;
    messagesUsed?: number;
    imagesUsed?: number;
  };
  error?: string;
}

const INFORMATION_TEMPLATE_FALLBACK_NAMES = [
  { slug: 'nepal-police', name: 'Nepal-police' },
  { slug: 'nepal-army', name: 'Nepal-Army' },
  { slug: 'sasastra-police', name: 'Sasastra-Police' },
  { slug: 'kharidar', name: 'Kharidar' },
  { slug: 'nayab-suba', name: 'Nayab-Suba' },
  { slug: 'airport', name: 'Airport' },
  { slug: 'teaching', name: 'Teaching' },
  { slug: 'loksewa', name: 'Loksewa' },
  { slug: 'bankinformation', name: 'Bankinformation' },
] as const;

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }

  return value as Record<string, unknown>;
}

function firstNonEmptyString(values: unknown[]): string | null {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) {
      return value.trim();
    }
  }

  return null;
}

export default function DatabaseDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const normalizedPhone = (() => {
    try {
      return decodeURIComponent(id).replace(/\D/g, '');
    } catch {
      return id.replace(/\D/g, '');
    }
  })();
  const conversationId = normalizedPhone ? `conv_${normalizedPhone}` : '';
  const [activeTab, setActiveTabState] = useState('all');
  const [copied, setCopied] = useState(false);
  const [isInfoEditing, setIsInfoEditing] = useState(false);
  const [infoNoteContent, setInfoNoteContent] = useState('');
  const [infoNoteDraft, setInfoNoteDraft] = useState('');
  const [infoTemplates, setInfoTemplates] = useState<InformationTemplate[]>([]);
  const [activeTemplateId, setActiveTemplateId] = useState<string | null>(null);
  const [isInfoLoading, setIsInfoLoading] = useState(false);
  const [isInfoSaving, setIsInfoSaving] = useState(false);
  const [isInfoExtracting, setIsInfoExtracting] = useState(false);
  const [infoExtractMessage, setInfoExtractMessage] = useState('');
  const [infoExtractError, setInfoExtractError] = useState('');
  const [infoExtractElapsedSeconds, setInfoExtractElapsedSeconds] = useState(0);
  const [isTemplateSaving, setIsTemplateSaving] = useState(false);
  const [activeTemplateMenuId, setActiveTemplateMenuId] = useState<string | null>(null);
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [isAddingTemplate, setIsAddingTemplate] = useState(false);
  const [deletingTemplateId, setDeletingTemplateId] = useState<string | null>(null);
  const [templateFormName, setTemplateFormName] = useState('');
  const [templateFormPrompt, setTemplateFormPrompt] = useState('');
  const [templateError, setTemplateError] = useState('');
  const [profileStatus, setProfileStatus] = useState<ProfileStatus>('Progress');
  const [paymentStatus, setPaymentStatus] = useState<YesNoStatus>('No');
  const [appliedStatus, setAppliedStatus] = useState<YesNoStatus>('No');
  const [isStatusSaving, setIsStatusSaving] = useState(false);
  const [clientImages, setClientImages] = useState<string[]>([]);
  const [clientImageDescriptors, setClientImageDescriptors] = useState<ClientImageDescriptor[]>([]);
  const [imagesRefreshToken, setImagesRefreshToken] = useState(0);
  const [isRefreshingImages, setIsRefreshingImages] = useState(false);
  const [imagesRefreshMessage, setImagesRefreshMessage] = useState('');
  const [headerName, setHeaderName] = useState<string>(SAMPLE_CLIENT.name);
  const [headerPhone, setHeaderPhone] = useState<string>(normalizedPhone || SAMPLE_CLIENT.phone);
  const [headerAvatarUrl, setHeaderAvatarUrl] = useState<string>('');
  const headerInitials = (() => {
    const parts = headerName
      .split(/\s+/)
      .map((part) => part.trim())
      .filter(Boolean);

    if (parts.length === 0) {
      return 'NA';
    }

    const first = parts[0]?.charAt(0) ?? '';
    const last = (parts.length > 1 ? parts[parts.length - 1] : parts[0])?.charAt(0) ?? '';
    return `${first}${last}`.toUpperCase() || 'NA';
  })();

  // Load tab from localStorage and persist on change
  useEffect(() => {
    const savedTab = localStorage.getItem('activeTab');
    if (savedTab) {
      setActiveTabState(savedTab);
    }
  }, []);

  const loadClientImages = useCallback(async (): Promise<ClientImagesLoadResult> => {
    if (!normalizedPhone || !conversationId) {
      return {
        images: [],
        descriptors: [],
      };
    }

    try {
      const response = await fetch(`/api/whatsapp/conversations/${encodeURIComponent(conversationId)}/messages`, {
        cache: 'no-store',
      });

      if (!response.ok) {
        return {
          images: [],
          descriptors: [],
        };
      }

      const payload: unknown = await response.json();
      const payloadRecord = asRecord(payload);
      const messages = Array.isArray(payloadRecord?.messages)
        ? (payloadRecord.messages as unknown[])
        : [];

      const resolved = messages
        .map((message) => asRecord(message))
        .filter((message): message is Record<string, unknown> => Boolean(message))
        .filter((message) => message.direction === 'inbound' && message.type === 'image')
        .map((message) => {
          const metadata = asRecord(message.metadata);
          const nestedMedia = asRecord(metadata?.media);

          const sourceUrl = firstNonEmptyString([
            message.mediaViewUrl,
            message.mediaUrl,
            message.mediaDownloadUrl,
            metadata?.mediaViewUrl,
            metadata?.mediaUrl,
            metadata?.url,
            metadata?.imageUrl,
            nestedMedia?.viewUrl,
            nestedMedia?.url,
          ]);

          const sourceMessageId = firstNonEmptyString([
            message.id,
            message.externalMessageId,
            message.messageId,
            metadata?.messageId,
          ]);

          const sourcePhoneE164 = firstNonEmptyString([
            message.phone,
            message.phoneE164,
            metadata?.phone,
            normalizedPhone,
          ]);

          if (!sourceUrl || !sourceMessageId || !sourcePhoneE164) {
            return null;
          }

          return {
            sourceUrl,
            sourceMessageId,
            sourcePhoneE164,
          };
        })
        .filter((entry): entry is ClientImageDescriptor => Boolean(entry));

      const uniqueResolved = resolved.filter((entry, index, array) => {
        const firstIndex = array.findIndex(
          (candidate) =>
            candidate.sourceUrl === entry.sourceUrl &&
            candidate.sourceMessageId === entry.sourceMessageId,
        );

        return firstIndex === index;
      });

      const proxiedImages = uniqueResolved.map(
        (entry) => `/api/whatsapp/media/proxy?src=${encodeURIComponent(entry.sourceUrl)}`,
      );

      return {
        images: proxiedImages,
        descriptors: uniqueResolved,
      };
    } catch {
      return {
        images: [],
        descriptors: [],
      };
    }
  }, [conversationId, normalizedPhone]);

  useEffect(() => {
    let alive = true;

    const loadInitialClientImages = async () => {
      const result = await loadClientImages();
      if (!alive) {
        return;
      }

      setClientImages(result.images);
      setClientImageDescriptors(result.descriptors);
    };

    void loadInitialClientImages();

    return () => {
      alive = false;
    };
  }, [loadClientImages]);

  const refreshClientImages = useCallback(async () => {
    if (isRefreshingImages) {
      return;
    }

    setIsRefreshingImages(true);
    setImagesRefreshMessage('');

    try {
      const result = await loadClientImages();
      setClientImages(result.images);
      setClientImageDescriptors(result.descriptors);
      setImagesRefreshToken((current) => current + 1);
      setImagesRefreshMessage('Refresh successful');
    } catch {
      setImagesRefreshMessage('Refresh failed');
    } finally {
      setIsRefreshingImages(false);
    }
  }, [isRefreshingImages, loadClientImages]);

  useEffect(() => {
    if (!imagesRefreshMessage) {
      return;
    }

    const timeout = window.setTimeout(() => {
      setImagesRefreshMessage('');
    }, 2200);

    return () => {
      window.clearTimeout(timeout);
    };
  }, [imagesRefreshMessage]);

  useEffect(() => {
    let alive = true;

    const loadHeaderStatuses = async () => {
      if (!headerPhone) {
        return;
      }

      try {
        const response = await fetch(
          `/api/database/client-status?phone=${encodeURIComponent(headerPhone)}`,
          {
            cache: 'no-store',
          },
        );

        if (!response.ok) {
          return;
        }

        const payload = (await response.json()) as HeaderStatusesResponse;
        const statuses = payload.statuses;

        if (!alive || !statuses) {
          return;
        }

        if (statuses.profileStatus === 'Progress' || statuses.profileStatus === 'Ready') {
          setProfileStatus(statuses.profileStatus);
        }

        if (statuses.paymentStatus === 'Yes' || statuses.paymentStatus === 'No') {
          setPaymentStatus(statuses.paymentStatus);
        }

        if (statuses.appliedStatus === 'Yes' || statuses.appliedStatus === 'No') {
          setAppliedStatus(statuses.appliedStatus);
        }
      } catch {
        // keep current local state on failure
      }
    };

    void loadHeaderStatuses();

    return () => {
      alive = false;
    };
  }, [headerPhone]);

  const saveHeaderStatuses = async (patch: {
    profileStatus?: ProfileStatus;
    paymentStatus?: YesNoStatus;
    appliedStatus?: YesNoStatus;
  }) => {
    if (!headerPhone) {
      return;
    }

    setIsStatusSaving(true);
    try {
      await fetch('/api/database/client-status', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          phone: headerPhone,
          ...patch,
        }),
      });
    } finally {
      setIsStatusSaving(false);
    }
  };

  useEffect(() => {
    let alive = true;

    const loadHeaderConversation = async () => {
      if (!conversationId || !normalizedPhone) {
        if (alive) {
          setHeaderName(SAMPLE_CLIENT.name);
          setHeaderPhone(SAMPLE_CLIENT.phone);
          setHeaderAvatarUrl('');
        }
        return;
      }

      try {
        const response = await fetch(`/api/whatsapp/conversations/${encodeURIComponent(conversationId)}/messages`, {
          cache: 'no-store',
        });

        if (!response.ok) {
          if (alive) {
            setHeaderName(SAMPLE_CLIENT.name);
            setHeaderPhone(normalizedPhone || SAMPLE_CLIENT.phone);
            setHeaderAvatarUrl('');
          }
          return;
        }

        const payload: unknown = await response.json();
        const payloadRecord = asRecord(payload);
        const conversation = asRecord(payloadRecord?.conversation);

        const nextName = firstNonEmptyString([
          conversation?.name,
          conversation?.displayName,
          conversation?.contactName,
          SAMPLE_CLIENT.name,
        ]) ?? SAMPLE_CLIENT.name;

        const nextPhone = firstNonEmptyString([
          conversation?.phone,
          normalizedPhone,
          SAMPLE_CLIENT.phone,
        ]) ?? SAMPLE_CLIENT.phone;

        const nextAvatarRaw = firstNonEmptyString([
          conversation?.avatarUrl,
          conversation?.profileImage,
          conversation?.image,
        ]);

        const nextAvatarUrl = nextAvatarRaw
          ? `/api/whatsapp/media/proxy?src=${encodeURIComponent(nextAvatarRaw)}`
          : '';

        if (!alive) {
          return;
        }

        setHeaderName(nextName);
        setHeaderPhone(nextPhone);
        setHeaderAvatarUrl(nextAvatarUrl);
      } catch {
        if (alive) {
          setHeaderName(SAMPLE_CLIENT.name);
          setHeaderPhone(normalizedPhone || SAMPLE_CLIENT.phone);
          setHeaderAvatarUrl('');
        }
      }
    };

    void loadHeaderConversation();

    return () => {
      alive = false;
    };
  }, [conversationId, normalizedPhone]);

  const loadInformationNoteForTemplate = useCallback(async (templateId: string) => {
    if (!headerPhone || !templateId) {
      setInfoNoteContent('');
      setInfoNoteDraft('');
      return;
    }

    const response = await fetch(
      `/api/database/information-notes?phone=${encodeURIComponent(headerPhone)}&templateId=${encodeURIComponent(templateId)}`,
      {
        cache: 'no-store',
      },
    );

    if (!response.ok) {
      setInfoNoteContent('');
      setInfoNoteDraft('');
      return;
    }

    const notePayload = (await response.json()) as InformationNoteResponse;
    const content = typeof notePayload.note?.content === 'string' ? notePayload.note.content : '';
    setInfoNoteContent(content);
    setInfoNoteDraft(content);
  }, [headerPhone]);

  const loadInformationData = useCallback(async () => {
    if (!headerPhone) {
      return;
    }

    setIsInfoLoading(true);
    try {
      const templatesResponse = await fetch(`/api/database/information-templates?phone=${encodeURIComponent(headerPhone)}`, {
        cache: 'no-store',
      });

      let resolvedTemplates: InformationTemplate[] = [];
      if (templatesResponse.ok) {
        const templatesPayload = (await templatesResponse.json()) as InformationTemplatesResponse;
        if (Array.isArray(templatesPayload.templates)) {
          resolvedTemplates = templatesPayload.templates;
        }
      }

      if (resolvedTemplates.length === 0) {
        resolvedTemplates = INFORMATION_TEMPLATE_FALLBACK_NAMES.map((item, index) => ({
          id: `global:${item.slug}`,
          phoneE164: 'global',
          slug: item.slug,
          name: item.name,
          prompt: '',
          sortOrder: index,
          createdAt: new Date(0).toISOString(),
          updatedAt: new Date(0).toISOString(),
        }));
      }

      resolvedTemplates.sort((left, right) => left.sortOrder - right.sortOrder);
      setInfoTemplates(resolvedTemplates);

      const nextActiveTemplateId =
        activeTemplateId && resolvedTemplates.some((template) => template.id === activeTemplateId)
          ? activeTemplateId
          : (resolvedTemplates[0]?.id ?? null);

      setActiveTemplateId(nextActiveTemplateId);
    } finally {
      setIsInfoLoading(false);
    }
  }, [headerPhone, activeTemplateId, loadInformationNoteForTemplate]);

  useEffect(() => {
    void loadInformationData();
  }, [loadInformationData]);

  useEffect(() => {
    if (!activeTemplateId) {
      return;
    }

    setIsInfoEditing(false);
    setInfoExtractMessage('');
    setInfoExtractError('');
    void loadInformationNoteForTemplate(activeTemplateId);
  }, [activeTemplateId, loadInformationNoteForTemplate]);

  const saveInformationNote = useCallback(async () => {
    if (!headerPhone || !activeTemplateId) {
      return;
    }

    setIsInfoSaving(true);
    try {
      const response = await fetch('/api/database/information-notes', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          phone: headerPhone,
          templateId: activeTemplateId,
          content: infoNoteDraft,
        }),
      });

      if (response.ok) {
        setInfoNoteContent(infoNoteDraft);
      }
    } finally {
      setIsInfoSaving(false);
    }
  }, [activeTemplateId, headerPhone, infoNoteDraft]);

  const handleInformationEditToggle = useCallback(() => {
    if (!activeTemplateId) {
      return;
    }

    if (isInfoEditing) {
      void saveInformationNote();
      setIsInfoEditing(false);
      return;
    }

    setInfoNoteDraft(infoNoteContent);
    setIsInfoEditing(true);
  }, [activeTemplateId, isInfoEditing, saveInformationNote, infoNoteContent]);

  const handleTemplateEditOpen = useCallback((template: InformationTemplate) => {
    setIsAddingTemplate(false);
    setActiveTemplateMenuId(null);
    setTemplateError('');
    setEditingTemplateId(template.id);
    setTemplateFormName(template.name);
    setTemplateFormPrompt(template.prompt);
  }, []);

  const handleTemplateAddOpen = useCallback(() => {
    setIsInfoEditing(false);
    setIsAddingTemplate(true);
    setActiveTemplateMenuId(null);
    setTemplateError('');
    setEditingTemplateId('new-template');
    setTemplateFormName('');
    setTemplateFormPrompt('');
  }, []);

  const handleTemplateEditClose = useCallback(() => {
    setEditingTemplateId(null);
    setIsAddingTemplate(false);
    setTemplateFormName('');
    setTemplateFormPrompt('');
    setTemplateError('');
  }, []);

  const handleTemplateSave = useCallback(async () => {
    if (!headerPhone || !editingTemplateId) {
      return;
    }

    const nextName = templateFormName.trim();
    if (!nextName) {
      setTemplateError('Name is required.');
      return;
    }

    setTemplateError('');
    setIsTemplateSaving(true);
    try {
      if (isAddingTemplate) {
        const createResponse = await fetch('/api/database/information-templates', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            phone: headerPhone,
            name: nextName,
            prompt: templateFormPrompt,
          }),
        });

        if (!createResponse.ok) {
          setTemplateError('Failed to create template.');
          return;
        }

        const payload = (await createResponse.json()) as { template?: InformationTemplate };
        const created = payload.template;
        if (created) {
          setInfoTemplates((previous) => [...previous, created].sort((left, right) => left.sortOrder - right.sortOrder));
          setActiveTemplateId(created.id);
        }

        handleTemplateEditClose();
        return;
      }

      const response = await fetch('/api/database/information-templates', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          phone: headerPhone,
          templateId: editingTemplateId,
          name: nextName,
          prompt: templateFormPrompt,
        }),
      });

      if (!response.ok) {
        setTemplateError('Failed to save template.');
        return;
      }

      const payload = (await response.json()) as { template?: InformationTemplate };
      const updated = payload.template;
      if (updated) {
        setInfoTemplates((previous) =>
          previous.map((template) =>
            template.id === updated.id
              ? {
                  ...template,
                  name: updated.name,
                  prompt: updated.prompt,
                  updatedAt: updated.updatedAt,
                }
              : template,
          ),
        );
      }

      handleTemplateEditClose();
    } finally {
      setIsTemplateSaving(false);
    }
  }, [editingTemplateId, handleTemplateEditClose, headerPhone, isAddingTemplate, templateFormName, templateFormPrompt]);

  const handleTemplateDelete = useCallback(async (template: InformationTemplate) => {
    if (!headerPhone) {
      return;
    }

    const confirmed = window.confirm(`Delete template "${template.name}"?`);
    if (!confirmed) {
      return;
    }

    setDeletingTemplateId(template.id);
    try {
      const response = await fetch(
        `/api/database/information-templates?phone=${encodeURIComponent(headerPhone)}&templateId=${encodeURIComponent(template.id)}`,
        {
          method: 'DELETE',
        },
      );

      if (!response.ok) {
        return;
      }

      setInfoTemplates((previous) => {
        const filtered = previous.filter((item) => item.id !== template.id);
        const fallbackId = filtered[0]?.id ?? null;

        if (activeTemplateId === template.id) {
          setActiveTemplateId(fallbackId);
          setIsInfoEditing(false);
        }

        return filtered;
      });

      setActiveTemplateMenuId(null);
    } finally {
      setDeletingTemplateId(null);
    }
  }, [activeTemplateId, headerPhone]);

  const handleInformationCopy = useCallback(() => {
    const textToCopy = isInfoEditing ? infoNoteDraft : infoNoteContent;
    navigator.clipboard.writeText(textToCopy).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }, [infoNoteContent, infoNoteDraft, isInfoEditing]);

  const handleInformationExtract = useCallback(async () => {
    if (isInfoExtracting || !headerPhone || !activeTemplateId || !conversationId) {
      return;
    }

    setInfoExtractError('');
    setInfoExtractMessage('');
    setIsInfoEditing(false);
    setIsInfoExtracting(true);

    try {
      const response = await fetch('/api/database/extract-gemini', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          phone: headerPhone,
          conversationId,
          templateId: activeTemplateId,
        }),
      });

      const payload = (await response.json()) as ExtractGeminiResponse;
      if (!response.ok) {
        setInfoExtractError(payload.error || 'Failed to extract information.');
        return;
      }

      const nextContent = typeof payload.note?.content === 'string'
        ? payload.note.content
        : (typeof payload.extracted === 'string' ? payload.extracted : '');

      setInfoNoteContent(nextContent);
      setInfoNoteDraft(nextContent);
      setInfoExtractMessage('Extraction complete');
    } catch {
      setInfoExtractError('Failed to extract information.');
    } finally {
      setIsInfoExtracting(false);
    }
  }, [activeTemplateId, conversationId, headerPhone, isInfoExtracting]);

  useEffect(() => {
    if (!infoExtractMessage && !infoExtractError) {
      return;
    }

    const timeout = window.setTimeout(() => {
      setInfoExtractMessage('');
      setInfoExtractError('');
    }, 2600);

    return () => {
      window.clearTimeout(timeout);
    };
  }, [infoExtractError, infoExtractMessage]);

  useEffect(() => {
    if (!isInfoExtracting) {
      setInfoExtractElapsedSeconds(0);
      return;
    }

    const timer = window.setInterval(() => {
      setInfoExtractElapsedSeconds((previous) => previous + 1);
    }, 1000);

    return () => {
      window.clearInterval(timer);
    };
  }, [isInfoExtracting]);

  const setActiveTab = (tab: string) => {
    setActiveTabState(tab);
    localStorage.setItem('activeTab', tab);
  };

  const renderTabContent = () => {
    switch (activeTab) {
      case 'all':
        return (
          <div className="space-y-6">
            {/* Key Metrics Grid */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <MetricCard 
                label="Service" 
                value={SAMPLE_CLIENT.service} 
                icon="🎯"
                bgColor="from-blue-50 to-blue-100"
                borderColor="border-blue-200"
              />
              <MetricCard 
                label="Profile Status" 
                value={profileStatus} 
                icon="📋"
                bgColor="from-purple-50 to-purple-100"
                borderColor="border-purple-200"
              />
              <MetricCard 
                label="Payment Status" 
                value={paymentStatus} 
                icon="💳"
                bgColor="from-green-50 to-green-100"
                borderColor="border-green-200"
              />
              <MetricCard 
                label="Application" 
                value={appliedStatus} 
                icon="✓"
                bgColor="from-orange-50 to-orange-100"
                borderColor="border-orange-200"
              />
            </div>

            {/* Main Info Cards */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              {/* Left Column - Personal & Contact Info */}
              <div className="lg:col-span-2 space-y-6">
                {/* Personal Information Card */}
                <div className="rounded-xl border border-nova-cyan/20 bg-gradient-to-br from-white to-nova-cyan/5 p-6 shadow-sm hover:shadow-md transition-all">
                  <h3 className="mb-4 flex items-center gap-2 text-lg font-semibold text-nova-navy">
                    <span className="text-xl">👤</span>
                    Personal Information
                  </h3>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="border-l-2 border-nova-cyan pl-3">
                      <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">Full Name</p>
                      <p className="text-sm font-semibold text-nova-navy">{SAMPLE_CLIENT.fullName}</p>
                    </div>
                    <div className="border-l-2 border-nova-cyan pl-3">
                      <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">Date of Birth</p>
                      <p className="text-sm font-semibold text-nova-navy">{SAMPLE_CLIENT.dateOfBirth}</p>
                    </div>
                    <div className="border-l-2 border-nova-cyan pl-3">
                      <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">Gender</p>
                      <p className="text-sm font-semibold text-nova-navy">{SAMPLE_CLIENT.gender}</p>
                    </div>
                    <div className="border-l-2 border-nova-cyan pl-3">
                      <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">Nationality</p>
                      <p className="text-sm font-semibold text-nova-navy">{SAMPLE_CLIENT.nationality}</p>
                    </div>
                    <div className="border-l-2 border-nova-cyan pl-3">
                      <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">Marital Status</p>
                      <p className="text-sm font-semibold text-nova-navy">{SAMPLE_CLIENT.maritalStatus}</p>
                    </div>
                    <div className="border-l-2 border-nova-cyan pl-3">
                      <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">Blood Type</p>
                      <p className="text-sm font-semibold text-nova-navy">{SAMPLE_CLIENT.bloodType}</p>
                    </div>
                  </div>
                </div>

                {/* Contact Information Card */}
                <div className="rounded-xl border border-nova-cyan/20 bg-gradient-to-br from-white to-nova-cyan/5 p-6 shadow-sm hover:shadow-md transition-all">
                  <h3 className="mb-4 flex items-center gap-2 text-lg font-semibold text-nova-navy">
                    <span className="text-xl">📞</span>
                    Contact Information
                  </h3>
                  <div className="space-y-3">
                    <div className="flex items-center gap-3 p-3 rounded-lg bg-nova-cyan/5 hover:bg-nova-cyan/10 transition-colors">
                      <Mail className="h-5 w-5 text-nova-cyan flex-shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">Email</p>
                        <p className="text-sm font-semibold text-nova-navy truncate">{SAMPLE_CLIENT.email}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 p-3 rounded-lg bg-nova-cyan/5 hover:bg-nova-cyan/10 transition-colors">
                      <Phone className="h-5 w-5 text-nova-cyan flex-shrink-0" />
                      <div>
                        <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">Phone</p>
                        <p className="text-sm font-semibold text-nova-navy">{SAMPLE_CLIENT.contactNumber}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 p-3 rounded-lg bg-nova-cyan/5 hover:bg-nova-cyan/10 transition-colors">
                      <MapPin className="h-5 w-5 text-nova-cyan flex-shrink-0" />
                      <div>
                        <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">Address</p>
                        <p className="text-sm font-semibold text-nova-navy">{SAMPLE_CLIENT.address}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 p-3 rounded-lg bg-nova-cyan/5 hover:bg-nova-cyan/10 transition-colors">
                      <MapPin className="h-5 w-5 text-nova-cyan flex-shrink-0" />
                      <div>
                        <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">Permanent Address</p>
                        <p className="text-sm font-semibold text-nova-navy">{SAMPLE_CLIENT.permanentAddress}</p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Education & Skills Card */}
                <div className="rounded-xl border border-nova-cyan/20 bg-gradient-to-br from-white to-nova-cyan/5 p-6 shadow-sm hover:shadow-md transition-all">
                  <h3 className="mb-4 flex items-center gap-2 text-lg font-semibold text-nova-navy">
                    <span className="text-xl">🎓</span>
                    Education & Skills
                  </h3>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="border-l-2 border-nova-cyan pl-3">
                      <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">Qualification</p>
                      <p className="text-sm font-semibold text-nova-navy">{SAMPLE_CLIENT.educationalQualification}</p>
                    </div>
                    <div className="border-l-2 border-nova-cyan pl-3">
                      <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">College</p>
                      <p className="text-sm font-semibold text-nova-navy">{SAMPLE_CLIENT.college}</p>
                    </div>
                    <div className="border-l-2 border-nova-cyan pl-3">
                      <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">GPA/Percentage</p>
                      <p className="text-sm font-semibold text-nova-navy">{SAMPLE_CLIENT.gpaPercentage}</p>
                    </div>
                    <div className="border-l-2 border-nova-cyan pl-3">
                      <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">Passing Year</p>
                      <p className="text-sm font-semibold text-nova-navy">{SAMPLE_CLIENT.passingYear}</p>
                    </div>
                  </div>
                  <div className="mt-4 pt-4 border-t border-nova-cyan/20">
                    <p className="mb-2 text-xs font-medium text-gray-500 uppercase tracking-wider">Skills</p>
                    <div className="flex flex-wrap gap-2">
                      {SAMPLE_CLIENT.skills.split(', ').map((skill, idx) => (
                        <span key={idx} className="inline-flex items-center rounded-full bg-nova-cyan/10 px-3 py-1 text-xs font-medium text-nova-cyan border border-nova-cyan/30">
                          {skill}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="mt-3 pt-3 border-t border-nova-cyan/20">
                    <p className="mb-2 text-xs font-medium text-gray-500 uppercase tracking-wider">Languages</p>
                    <div className="flex flex-wrap gap-2">
                      {SAMPLE_CLIENT.languagesKnown.split(', ').map((lang, idx) => (
                        <span key={idx} className="inline-flex items-center rounded-full bg-purple-50 px-3 py-1 text-xs font-medium text-purple-700 border border-purple-200">
                          {lang}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Column - Employment & Status */}
              <div className="space-y-6">
                {/* Employment Information */}
                <div className="rounded-xl border border-nova-cyan/20 bg-gradient-to-br from-white to-nova-cyan/5 p-6 shadow-sm hover:shadow-md transition-all">
                  <h3 className="mb-4 flex items-center gap-2 text-lg font-semibold text-nova-navy">
                    <span className="text-xl">💼</span>
                    Employment
                  </h3>
                  <div className="space-y-3">
                    <div>
                      <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">Organization</p>
                      <p className="text-sm font-semibold text-nova-navy">{SAMPLE_CLIENT.workingOrganization}</p>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">Position</p>
                      <p className="text-sm font-semibold text-nova-navy">{SAMPLE_CLIENT.position}</p>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">Experience</p>
                      <p className="text-sm font-semibold text-nova-navy">{SAMPLE_CLIENT.workExperience}</p>
                    </div>
                    <div className="pt-3 border-t border-nova-cyan/20">
                      <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">Salary</p>
                      <p className="text-sm font-semibold text-nova-navy text-green-600">{SAMPLE_CLIENT.salary}</p>
                    </div>
                  </div>
                </div>

                {/* Status Overview */}
                <div className="rounded-xl border border-nova-cyan/20 bg-gradient-to-br from-white to-nova-cyan/5 p-6 shadow-sm hover:shadow-md transition-all">
                  <h3 className="mb-4 flex items-center gap-2 text-lg font-semibold text-nova-navy">
                    <span className="text-xl">📊</span>
                    Status Overview
                  </h3>
                  <div className="space-y-3">
                    <div className="flex items-center justify-between p-3 rounded-lg bg-blue-50 border border-blue-200">
                      <span className="text-sm font-medium text-blue-900">Profile Status</span>
                      <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                        profileStatus === 'Ready'
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-blue-100 text-blue-700'
                      }`}>{profileStatus}</span>
                    </div>
                    <div className="flex items-center justify-between p-3 rounded-lg bg-green-50 border border-green-200">
                      <span className="text-sm font-medium text-green-900">Payment Status</span>
                      <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                        paymentStatus === 'Yes'
                          ? 'bg-green-100 text-green-700'
                          : 'bg-red-100 text-red-700'
                      }`}>{paymentStatus}</span>
                    </div>
                    <div className="flex items-center justify-between p-3 rounded-lg bg-orange-50 border border-orange-200">
                      <span className="text-sm font-medium text-orange-900">Application</span>
                      <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                        appliedStatus === 'Yes'
                          ? 'bg-orange-100 text-orange-700'
                          : 'bg-red-100 text-red-700'
                      }`}>{appliedStatus}</span>
                    </div>
                    <div className="flex items-center justify-between p-3 rounded-lg bg-purple-50 border border-purple-200">
                      <span className="text-sm font-medium text-purple-900">Service Type</span>
                      <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-purple-100 text-purple-700">{SAMPLE_CLIENT.service}</span>
                    </div>
                  </div>
                </div>

                {/* Health & Emergency */}
                <div className="rounded-xl border border-nova-cyan/20 bg-gradient-to-br from-white to-nova-cyan/5 p-6 shadow-sm hover:shadow-md transition-all">
                  <h3 className="mb-4 flex items-center gap-2 text-lg font-semibold text-nova-navy">
                    <span className="text-xl">🏥</span>
                    Health & Emergency
                  </h3>
                  <div className="space-y-3">
                    <div>
                      <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">Health Status</p>
                      <p className="text-sm font-semibold text-nova-navy text-green-600">{SAMPLE_CLIENT.healthStatus}</p>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">Emergency Contact</p>
                      <p className="text-sm font-semibold text-nova-navy">{SAMPLE_CLIENT.emergencyContact}</p>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">Citizenship Number</p>
                      <p className="text-sm font-semibold text-nova-navy font-mono text-xs">{SAMPLE_CLIENT.citizenshipNumber}</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Activity Timeline */}
            <div className="rounded-xl border border-nova-cyan/20 bg-gradient-to-br from-white to-nova-cyan/5 p-6 shadow-sm hover:shadow-md transition-all">
              <h3 className="mb-6 flex items-center gap-2 text-lg font-semibold text-nova-navy">
                <span className="text-xl">📅</span>
                Recent Activities
              </h3>
              <div className="space-y-4">
                <ActivityItem 
                  icon="📝" 
                  title="Profile Created" 
                  description={`Profile for ${SAMPLE_CLIENT.name} has been created`}
                  time="2 weeks ago"
                  status="completed"
                />
                <ActivityItem 
                  icon="💳" 
                  title="Payment Completed" 
                  description={`Payment of ${SAMPLE_CLIENT.salary} has been processed`}
                  time="1 week ago"
                  status="completed"
                />
                <ActivityItem 
                  icon="📋" 
                  title="Application Submitted" 
                  description={`Application for ${SAMPLE_CLIENT.service} submitted`}
                  time="5 days ago"
                  status="completed"
                />
                <ActivityItem 
                  icon="🔍" 
                  title="Under Review" 
                  description="Application is under review"
                  time="In Progress"
                  status="in-progress"
                />
                <ActivityItem 
                  icon="⏳" 
                  title="Awaiting Decision" 
                  description="Waiting for final decision"
                  time="Pending"
                  status="pending"
                />
              </div>
            </div>
          </div>
        );
      case 'images':
        return (
          <ImageEditor
            conversationId={conversationId}
            initialImages={clientImages}
            initialImageDescriptors={clientImageDescriptors}
            refreshToken={imagesRefreshToken}
          />
        );
      case 'informations':
        const editingTemplate = infoTemplates.find((template) => template.id === editingTemplateId) ?? null;
        const activeTemplate = infoTemplates.find((template) => template.id === activeTemplateId) ?? null;

        return (
          <div className="rounded-lg border border-nova-cyan/20 bg-gradient-to-br from-white to-nova-cyan/5 p-6 shadow-sm relative">
            <div className="mb-5 flex flex-wrap items-center gap-2 border-b border-nova-cyan/20 pb-3">
              {infoTemplates.map((template) => {
                const menuOpen = activeTemplateMenuId === template.id;

                return (
                  <div key={template.id} className="group relative inline-flex items-center rounded-md border border-nova-cyan/20 bg-white px-2 py-1 text-xs text-nova-navy shadow-sm">
                    <button
                      type="button"
                      onClick={() => {
                        setIsInfoEditing(false);
                        setActiveTemplateId(template.id);
                      }}
                      className={`mr-1.5 whitespace-nowrap rounded px-1 py-0.5 ${
                        activeTemplateId === template.id ? 'bg-nova-cyan/15 font-semibold text-nova-cyan' : 'text-nova-navy'
                      }`}
                    >
                      {template.name}
                    </button>
                    <button
                      type="button"
                      aria-label={`Open actions for ${template.name}`}
                      onClick={() => setActiveTemplateMenuId((previous) => (previous === template.id ? null : template.id))}
                      className="rounded p-0.5 text-slate-500 opacity-0 transition-opacity group-hover:opacity-100 hover:bg-slate-100 hover:text-slate-700"
                    >
                      <MoreVertical className="h-3.5 w-3.5" />
                    </button>

                    {menuOpen ? (
                      <div className="absolute left-0 top-full z-10 mt-1 min-w-[100px] rounded-md border border-slate-200 bg-white py-1 shadow-lg">
                        <button
                          type="button"
                          onClick={() => handleTemplateEditOpen(template)}
                          className="block w-full px-3 py-1 text-left text-xs text-slate-700 hover:bg-slate-50"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={deletingTemplateId === template.id}
                          onClick={() => {
                            void handleTemplateDelete(template);
                          }}
                          className="block w-full px-3 py-1 text-left text-xs text-red-600 hover:bg-red-50 disabled:opacity-70"
                        >
                          {deletingTemplateId === template.id ? 'Deleting...' : 'Delete'}
                        </button>
                      </div>
                    ) : null}
                  </div>
                );
              })}

              <button
                type="button"
                onClick={handleTemplateAddOpen}
                className="inline-flex items-center rounded-md border border-nova-cyan bg-white px-2.5 py-1 text-xs font-semibold text-nova-cyan shadow-sm hover:bg-nova-cyan/10"
              >
                + Add
              </button>
            </div>

            <div className="relative mt-2 rounded-lg border border-nova-cyan/20 bg-white p-3">
              <div className="pointer-events-none absolute right-3 top-3 z-10 rounded-lg bg-white/95 p-1 shadow-sm">
                <div className="pointer-events-auto flex items-center gap-2">
                  <button
                    type="button"
                    onClick={(event) => {
                      event.preventDefault();
                      void handleInformationExtract();
                    }}
                    disabled={!activeTemplate || isInfoExtracting}
                    title={isInfoExtracting ? 'Extracting...' : 'Extract'}
                    aria-label="Extract"
                    className={`inline-flex h-[46px] w-[46px] items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 shadow-sm ${
                      isInfoExtracting ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'
                    }`}
                  >
                    {isInfoExtracting ? (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    ) : (
                      <FileText className="h-5 w-5" />
                    )}
                  </button>

                  <button
                    onClick={handleInformationEditToggle}
                    disabled={isInfoSaving || !activeTemplate}
                    className={`flex cursor-pointer items-center justify-center rounded-lg px-4 py-2.5 shadow-lg transition-all duration-300 ${
                      isInfoEditing
                        ? 'bg-green-500 text-white scale-110'
                        : 'bg-slate-700 text-white hover:bg-slate-800 hover:shadow-xl hover:scale-110'
                    }`}
                    title="Edit"
                  >
                    {isInfoEditing ? (
                      <Check className="h-6 w-6" />
                    ) : (
                      <Pencil className="h-6 w-6" />
                    )}
                  </button>

                  <button
                    onClick={handleInformationCopy}
                    disabled={!activeTemplate}
                    className={`flex cursor-pointer items-center justify-center rounded-lg px-4 py-2.5 shadow-lg transition-all duration-300 ${
                      copied
                        ? 'bg-green-500 text-white scale-110'
                        : 'bg-nova-cyan text-white hover:bg-nova-blue hover:shadow-xl hover:scale-110'
                    }`}
                    title="Copy"
                  >
                    {copied ? (
                      <Check className="h-6 w-6" />
                    ) : (
                      <Copy className="h-6 w-6" />
                    )}
                  </button>
                </div>
              </div>

              <div className="mb-2 pr-36 text-xs font-medium text-slate-600">
                {activeTemplate ? `Notepad: ${activeTemplate.name}` : 'Select a template to start writing'}
              </div>

              <textarea
                value={isInfoEditing ? infoNoteDraft : infoNoteContent}
                readOnly={!isInfoEditing || !activeTemplate}
                onChange={(event) => setInfoNoteDraft(event.target.value)}
                placeholder={
                  isInfoLoading
                    ? 'Loading information...'
                    : activeTemplate
                      ? `Write ${activeTemplate.name} information notes here...`
                      : 'Select a template to write notes...'
                }
                className="h-[360px] w-full resize-y rounded-md border border-nova-cyan/20 p-3 text-sm text-slate-700 outline-none focus:border-nova-cyan"
              />
              <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
                <span>
                  {infoExtractError
                    ? infoExtractError
                    : infoExtractMessage
                      ? infoExtractMessage
                      : isInfoExtracting
                        ? `Extracting... ${infoExtractElapsedSeconds}s`
                        : isInfoSaving
                          ? 'Saving...'
                          : isInfoEditing
                            ? 'Editing mode'
                            : 'View mode'}
                </span>
                <span>{(isInfoEditing ? infoNoteDraft : infoNoteContent).length} chars</span>
              </div>
            </div>

            {editingTemplateId ? (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 px-4">
                <div className="w-full max-w-lg rounded-xl border border-nova-cyan/25 bg-white p-5 shadow-2xl">
                  <div className="mb-4 flex items-center justify-between">
                    <h3 className="text-base font-semibold text-nova-navy">
                      {isAddingTemplate ? 'Add Template' : 'Edit Template'}
                    </h3>
                    <button
                      type="button"
                      onClick={handleTemplateEditClose}
                      className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-700"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="space-y-3">
                    <label className="block text-xs font-medium text-slate-700">
                      Name
                      <input
                        value={templateFormName}
                        onChange={(event) => setTemplateFormName(event.target.value)}
                        className="mt-1 h-10 w-full rounded-md border border-nova-cyan/30 px-3 text-sm outline-none focus:border-nova-cyan"
                      />
                    </label>

                    <label className="block text-xs font-medium text-slate-700">
                      Prompt
                      <textarea
                        value={templateFormPrompt}
                        onChange={(event) => setTemplateFormPrompt(event.target.value)}
                        className="mt-1 h-36 w-full rounded-md border border-nova-cyan/30 px-3 py-2 text-sm outline-none focus:border-nova-cyan"
                      />
                    </label>

                    {templateError ? (
                      <p className="text-xs text-red-600">{templateError}</p>
                    ) : null}
                  </div>

                  <div className="mt-5 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={handleTemplateEditClose}
                      className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void handleTemplateSave();
                      }}
                      disabled={isTemplateSaving}
                      className="rounded-md bg-nova-cyan px-4 py-2 text-sm font-medium text-white hover:bg-nova-blue disabled:cursor-not-allowed disabled:opacity-70"
                    >
                      {isTemplateSaving ? 'Saving...' : isAddingTemplate ? 'Add' : 'Save'}
                    </button>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        );
      case 'services':
        return <ServicesList />;
      case 'settings':
        return (
          <div className="space-y-6">
            {/* Settings Header */}
            <div className="rounded-xl border border-nova-cyan/20 bg-gradient-to-br from-white to-nova-cyan/5 p-6 shadow-sm">
              <h3 className="mb-2 text-lg font-semibold text-nova-navy">Profile Settings</h3>
              <p className="text-sm text-gray-600">Manage your account preferences and notification settings</p>
            </div>

            {/* Notification Settings */}
            <div className="rounded-xl border border-nova-cyan/20 bg-gradient-to-br from-white to-nova-cyan/5 p-6 shadow-sm hover:shadow-md transition-all">
              <div className="mb-6 flex items-center gap-2">
                <span className="text-2xl">🔔</span>
                <h3 className="text-lg font-semibold text-nova-navy">Notifications</h3>
              </div>
              <div className="space-y-4">
                <SettingToggleWithDescription 
                  label="Email Notifications" 
                  description="Receive important updates via email"
                  defaultChecked={true} 
                />
                <SettingToggleWithDescription 
                  label="SMS Alerts" 
                  description="Get time-sensitive alerts through SMS"
                  defaultChecked={false} 
                />
                <SettingToggleWithDescription 
                  label="Payment Reminders" 
                  description="Receive payment due date reminders"
                  defaultChecked={true} 
                />
                <SettingToggleWithDescription 
                  label="Application Status Updates" 
                  description="Get notifications about application progress"
                  defaultChecked={true} 
                />
              </div>
            </div>

            {/* Privacy Settings */}
            <div className="rounded-xl border border-nova-cyan/20 bg-gradient-to-br from-white to-nova-cyan/5 p-6 shadow-sm hover:shadow-md transition-all">
              <div className="mb-6 flex items-center gap-2">
                <span className="text-2xl">🔐</span>
                <h3 className="text-lg font-semibold text-nova-navy">Privacy & Visibility</h3>
              </div>
              <div className="space-y-4">
                <SettingToggleWithDescription 
                  label="Show in Public Directory" 
                  description="Make your profile visible to other users"
                  defaultChecked={true} 
                />
                <SettingToggleWithDescription 
                  label="Allow Profile Search" 
                  description="Allow others to find you through search"
                  defaultChecked={true} 
                />
                <SettingToggleWithDescription 
                  label="Share Contact Information" 
                  description="Display contact details on your profile"
                  defaultChecked={false} 
                />
              </div>
            </div>

            {/* WhatsApp Chat Settings */}
            <div className="rounded-xl border border-green-300 bg-gradient-to-br from-green-50 to-green-100/30 p-6 shadow-sm hover:shadow-md transition-all">
              <div className="mb-6 flex items-center gap-2">
                <span className="text-2xl">💬</span>
                <h3 className="text-lg font-semibold text-green-700">WhatsApp Chat Settings</h3>
              </div>
              <div className="space-y-4">
                <SettingToggleWithDescription 
                  label="Enable Chat Notifications" 
                  description="Get notified when new messages arrive"
                  defaultChecked={true} 
                />
                <SettingToggleWithDescription 
                  label="Message Sound Alert" 
                  description="Play sound for incoming messages"
                  defaultChecked={true} 
                />
                <SettingToggleWithDescription 
                  label="Auto-Reply on Away" 
                  description="Send automatic replies when offline"
                  defaultChecked={true} 
                />
                <SettingToggleWithDescription 
                  label="Chat History Sync" 
                  description="Automatically sync chat history to CRM"
                  defaultChecked={true} 
                />
              </div>
            </div>

            {/* Message Management Settings */}
            <div className="rounded-xl border border-blue-300 bg-gradient-to-br from-blue-50 to-blue-100/30 p-6 shadow-sm hover:shadow-md transition-all">
              <div className="mb-6 flex items-center gap-2">
                <span className="text-2xl">📨</span>
                <h3 className="text-lg font-semibold text-blue-700">Message Management</h3>
              </div>
              <div className="space-y-4">
                <SettingToggleWithDescription 
                  label="Use Message Templates" 
                  description="Enable pre-defined message templates"
                  defaultChecked={true} 
                />
                <SettingToggleWithDescription 
                  label="Schedule Messages" 
                  description="Allow scheduling messages for later"
                  defaultChecked={true} 
                />
                <SettingToggleWithDescription 
                  label="Message Tagging" 
                  description="Organize messages with custom tags"
                  defaultChecked={true} 
                />
                <SettingToggleWithDescription 
                  label="Conversation Archiving" 
                  description="Auto-archive old conversations"
                  defaultChecked={false} 
                />
              </div>
            </div>

            {/* Contact Management Settings */}
            <div className="rounded-xl border border-purple-300 bg-gradient-to-br from-purple-50 to-purple-100/30 p-6 shadow-sm hover:shadow-md transition-all">
              <div className="mb-6 flex items-center gap-2">
                <span className="text-2xl">👥</span>
                <h3 className="text-lg font-semibold text-purple-700">Contact Management</h3>
              </div>
              <div className="space-y-4">
                <SettingToggleWithDescription 
                  label="Sync Phone Contacts" 
                  description="Automatically sync WhatsApp contacts"
                  defaultChecked={true} 
                />
                <SettingToggleWithDescription 
                  label="Group Chat Support" 
                  description="Include group conversations in CRM"
                  defaultChecked={true} 
                />
                <SettingToggleWithDescription 
                  label="Contact Status Updates" 
                  description="Track contact status changes"
                  defaultChecked={true} 
                />
                <SettingToggleWithDescription 
                  label="Duplicate Contact Detection" 
                  description="Automatically detect duplicate contacts"
                  defaultChecked={true} 
                />
              </div>
            </div>

            {/* Automation Settings */}
            <div className="rounded-xl border border-orange-300 bg-gradient-to-br from-orange-50 to-orange-100/30 p-6 shadow-sm hover:shadow-md transition-all">
              <div className="mb-6 flex items-center gap-2">
                <span className="text-2xl">🤖</span>
                <h3 className="text-lg font-semibold text-orange-700">Automation & Smart Features</h3>
              </div>
              <div className="space-y-4">
                <SettingToggleWithDescription 
                  label="Smart Replies" 
                  description="Get AI-powered message suggestions"
                  defaultChecked={true} 
                />
                <SettingToggleWithDescription 
                  label="Chatbot Integration" 
                  description="Enable automated chatbot responses"
                  defaultChecked={false} 
                />
                <SettingToggleWithDescription 
                  label="Follow-up Reminders" 
                  description="Get reminded to follow up with contacts"
                  defaultChecked={true} 
                />
                <SettingToggleWithDescription 
                  label="Auto-Categorize Chats" 
                  description="Automatically categorize conversations"
                  defaultChecked={true} 
                />
              </div>
            </div>

            {/* Media & Files Settings */}
            <div className="rounded-xl border border-indigo-300 bg-gradient-to-br from-indigo-50 to-indigo-100/30 p-6 shadow-sm hover:shadow-md transition-all">
              <div className="mb-6 flex items-center gap-2">
                <span className="text-2xl">📁</span>
                <h3 className="text-lg font-semibold text-indigo-700">Media & Files</h3>
              </div>
              <div className="space-y-4">
                <SettingToggleWithDescription 
                  label="Auto-Save Media Files" 
                  description="Automatically save received images and documents"
                  defaultChecked={true} 
                />
                <SettingToggleWithDescription 
                  label="Cloud Backup" 
                  description="Backup conversations to cloud storage"
                  defaultChecked={true} 
                />
                <SettingToggleWithDescription 
                  label="Compress Large Files" 
                  description="Automatically compress large media before sending"
                  defaultChecked={true} 
                />
                <SettingToggleWithDescription 
                  label="Voice Message Transcription" 
                  description="Auto-transcribe voice messages to text"
                  defaultChecked={false} 
                />
              </div>
            </div>

            {/* Privacy & Encryption Settings */}
            <div className="rounded-xl border border-cyan-300 bg-gradient-to-br from-cyan-50 to-cyan-100/30 p-6 shadow-sm hover:shadow-md transition-all">
              <div className="mb-6 flex items-center gap-2">
                <span className="text-2xl">🛡️</span>
                <h3 className="text-lg font-semibold text-cyan-700">Privacy & Encryption</h3>
              </div>
              <div className="space-y-4">
                <SettingToggleWithDescription 
                  label="End-to-End Encryption" 
                  description="Encrypt all stored conversations"
                  defaultChecked={true} 
                />
                <SettingToggleWithDescription 
                  label="Hide Sensitive Data" 
                  description="Mask phone numbers and personal info in logs"
                  defaultChecked={true} 
                />
                <SettingToggleWithDescription 
                  label="Message Retention Policy" 
                  description="Auto-delete old messages (30 days)"
                  defaultChecked={false} 
                />
                <SettingToggleWithDescription 
                  label="Conversation Privacy Lock" 
                  description="Require password for sensitive conversations"
                  defaultChecked={false} 
                />
              </div>
            </div>

            {/* Advanced Analytics Settings */}
            <div className="rounded-xl border border-teal-300 bg-gradient-to-br from-teal-50 to-teal-100/30 p-6 shadow-sm hover:shadow-md transition-all">
              <div className="mb-6 flex items-center gap-2">
                <span className="text-2xl">📊</span>
                <h3 className="text-lg font-semibold text-teal-700">Analytics & Reporting</h3>
              </div>
              <div className="space-y-4">
                <SettingToggleWithDescription 
                  label="Track Message Analytics" 
                  description="Track read rates, response times, and engagement"
                  defaultChecked={true} 
                />
                <SettingToggleWithDescription 
                  label="Customer Journey Tracking" 
                  description="Monitor customer interactions and stages"
                  defaultChecked={true} 
                />
                <SettingToggleWithDescription 
                  label="Generate Performance Reports" 
                  description="Auto-generate weekly performance reports"
                  defaultChecked={true} 
                />
                <SettingToggleWithDescription 
                  label="Sentiment Analysis" 
                  description="Analyze chat sentiment and customer satisfaction"
                  defaultChecked={false} 
                />
              </div>
            </div>

            {/* Account Settings */}
            <div className="rounded-xl border border-nova-cyan/20 bg-gradient-to-br from-white to-nova-cyan/5 p-6 shadow-sm hover:shadow-md transition-all">
              <div className="mb-6 flex items-center gap-2">
                <span className="text-2xl">⚙️</span>
                <h3 className="text-lg font-semibold text-nova-navy">Account & Security</h3>
              </div>
              <div className="space-y-4">
                <SettingToggleWithDescription 
                  label="Two-Factor Authentication" 
                  description="Add an extra layer of security to your account"
                  defaultChecked={false} 
                />
                <SettingToggleWithDescription 
                  label="Login Alerts" 
                  description="Receive alerts for new login attempts"
                  defaultChecked={true} 
                />
                <SettingToggleWithDescription 
                  label="Remember This Device" 
                  description="Stay logged in on this device"
                  defaultChecked={true} 
                />
              </div>
            </div>

            {/* Data & Privacy */}
            <div className="rounded-xl border border-nova-cyan/20 bg-gradient-to-br from-white to-nova-cyan/5 p-6 shadow-sm hover:shadow-md transition-all">
              <div className="mb-6 flex items-center gap-2">
                <span className="text-2xl">📊</span>
                <h3 className="text-lg font-semibold text-nova-navy">Data & Analytics</h3>
              </div>
              <div className="space-y-4">
                <SettingToggleWithDescription 
                  label="Allow Analytics" 
                  description="Help us improve by sharing usage data"
                  defaultChecked={true} 
                />
                <SettingToggleWithDescription 
                  label="Marketing Communications" 
                  description="Receive promotional offers and updates"
                  defaultChecked={false} 
                />
                <SettingToggleWithDescription 
                  label="Data Export" 
                  description="Allow downloading your account data"
                  defaultChecked={true} 
                />
              </div>
            </div>

            {/* Danger Zone */}
            <div className="rounded-xl border border-red-300 bg-gradient-to-br from-red-50 to-red-100/50 p-6 shadow-sm hover:shadow-md transition-all">
              <div className="mb-6 flex items-center gap-2">
                <span className="text-2xl">⚠️</span>
                <h3 className="text-lg font-semibold text-red-700">Danger Zone</h3>
              </div>
              <div className="space-y-3">
                <button className="w-full rounded-lg border border-red-300 bg-white px-4 py-3 text-sm font-medium text-red-600 hover:bg-red-50 transition-colors">
                  Reset Password
                </button>
                <button className="w-full rounded-lg border border-red-300 bg-white px-4 py-3 text-sm font-medium text-red-600 hover:bg-red-50 transition-colors">
                  Archive Profile
                </button>
                <button className="w-full rounded-lg border-2 border-red-600 bg-red-600 px-4 py-3 text-sm font-medium text-white hover:bg-red-700 transition-colors">
                  Delete Account
                </button>
              </div>
            </div>
          </div>
        );
      default:
        return null;
    }
  };

  return (
    <DashboardShell>
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100">
      {/* Header with Profile Card */}
      <div className="border-b border-nova-cyan/20 bg-white/50 backdrop-blur-xl">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          <div className="flex items-center gap-4">
            <Link
              href="/database"
              className="inline-flex items-center justify-center rounded-lg p-2 hover:bg-nova-cyan/10 transition-colors"
            >
              <ChevronLeft className="h-5 w-5 text-nova-navy" />
            </Link>
            <div className="flex w-full flex-col gap-4 sm:flex-row sm:items-center">
              {/* Profile Image */}
              {headerAvatarUrl ? (
                <img
                  src={headerAvatarUrl}
                  alt={headerName}
                  className="h-16 w-16 flex-shrink-0 rounded-full shadow-md object-cover"
                />
              ) : (
                <div className="flex h-16 w-16 flex-shrink-0 items-center justify-center rounded-full bg-nova-cyan/15 text-lg font-bold text-nova-navy shadow-md">
                  {headerInitials}
                </div>
              )}
              {/* Profile Info */}
              <div className="flex-1 min-w-0">
                <h1 className="text-2xl font-bold text-nova-navy truncate">{headerName}</h1>
                <div className="mt-2 flex flex-wrap gap-4 text-sm text-gray-600">
                  <div className="flex items-center gap-1.5">
                    <Mail className="h-4 w-4 text-nova-cyan" />
                    <span>-</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Phone className="h-4 w-4 text-nova-cyan" />
                    <span>{headerPhone || '-'}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <MapPin className="h-4 w-4 text-nova-cyan" />
                    <span>-</span>
                  </div>
                </div>
              </div>
              {/* Status Controls */}
              <div className="w-full sm:w-auto">
                <div className="flex flex-wrap items-center justify-start gap-3 sm:justify-end">
                  <StatusDropdownControl
                    label="Profile"
                    value={profileStatus}
                    options={PROFILE_STATUS_OPTIONS}
                    disabled={isStatusSaving}
                    onChange={(value) => {
                      const next = value as ProfileStatus;
                      setProfileStatus(next);
                      void saveHeaderStatuses({ profileStatus: next });
                    }}
                  />
                  <StatusDropdownControl
                    label="Payment"
                    value={paymentStatus}
                    options={YES_NO_STATUS_OPTIONS}
                    disabled={isStatusSaving}
                    onChange={(value) => {
                      const next = value as YesNoStatus;
                      setPaymentStatus(next);
                      void saveHeaderStatuses({ paymentStatus: next });
                    }}
                  />
                  <StatusDropdownControl
                    label="Applied"
                    value={appliedStatus}
                    options={YES_NO_STATUS_OPTIONS}
                    disabled={isStatusSaving}
                    onChange={(value) => {
                      const next = value as YesNoStatus;
                      setAppliedStatus(next);
                      void saveHeaderStatuses({ appliedStatus: next });
                    }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Tab Navigation */}
        <div className="mb-8 rounded-xl border border-nova-cyan/30 bg-white/60 backdrop-blur-xl shadow-lg shadow-nova-cyan/5">
          <div className="border-b border-nova-cyan/20">
            <div className="flex items-center justify-between">
              <div className="flex overflow-x-auto">
                {TABS.map((tab) => {
                  const Icon = tab.icon;
                  return (
                    <button
                      key={tab.id}
                      onClick={() => setActiveTab(tab.id)}
                      className={`relative flex items-center gap-2 whitespace-nowrap border-b-2 px-3 py-3 text-xs font-medium transition-all duration-200 hover:text-nova-navy sm:px-4 sm:py-4 sm:text-sm lg:px-6 ${
                        activeTab === tab.id
                          ? 'border-nova-cyan text-nova-cyan'
                          : 'border-transparent text-gray-600 hover:border-nova-cyan/50'
                      }`}
                    >
                      {Icon && <Icon className="h-4 w-4" />}
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <div className="pr-4 flex items-center gap-2">
                <button
                  type="button"
                  title="Extract (coming soon)"
                  disabled
                  aria-label="Extract"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 shadow-sm"
                >
                  <FileText className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  title={isRefreshingImages ? 'Refreshing images...' : 'Refresh images'}
                  onClick={() => {
                    void refreshClientImages();
                  }}
                  disabled={isRefreshingImages}
                  aria-label="Refresh images"
                  className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border bg-white text-slate-600 shadow-sm transition-colors ${
                    isRefreshingImages
                      ? 'cursor-not-allowed border-slate-200 opacity-70'
                      : 'border-slate-200 hover:border-nova-cyan/40 hover:text-nova-cyan'
                  }`}
                >
                  <RefreshCw className={`h-4 w-4 ${isRefreshingImages ? 'animate-spin' : ''}`} />
                </button>

                {imagesRefreshMessage ? (
                  <span
                    className={`rounded-md border px-2 py-1 text-[11px] font-semibold ${
                      imagesRefreshMessage.toLowerCase().includes('failed')
                        ? 'border-red-200 bg-red-50 text-red-700'
                        : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    }`}
                  >
                    {imagesRefreshMessage}
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          {/* Tab Content */}
          <div className="p-3 sm:p-5 lg:p-8">
            <div className="animate-fadeIn">{renderTabContent()}</div>
          </div>
        </div>
      </div>
    </div>
    </DashboardShell>
  );
}

// Helper Components
function StatusDropdownControl({
  label,
  value,
  options,
  disabled,
  onChange,
}: {
  label: string;
  value: string;
  options: readonly string[];
  disabled?: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <label className="flex min-w-[210px] items-center justify-between gap-3 rounded-2xl border border-nova-cyan/35 bg-white/85 px-3.5 py-2.5 text-xs shadow-sm backdrop-blur">
      <span className="text-sm font-semibold text-nova-navy/90">{label}</span>
      <select
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        className="h-8 rounded-xl border border-nova-cyan/40 bg-white px-3 text-sm font-semibold text-nova-cyan focus:border-nova-cyan focus:outline-none"
      >
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </label>
  );
}

function InfoCard({ title, content }: { title: string; content: string }) {
  return (
    <div className="rounded-lg border border-nova-cyan/20 bg-gradient-to-br from-white to-nova-cyan/5 p-6 shadow-sm hover:shadow-md hover:border-nova-cyan/40 transition-all">
      <h3 className="mb-2 text-lg font-semibold text-nova-navy">{title}</h3>
      <p className="text-gray-600">{content}</p>
    </div>
  );
}

function SettingToggle({ label, defaultChecked }: { label: string; defaultChecked: boolean }) {
  const [checked, setChecked] = useState(defaultChecked);

  return (
    <div className="flex items-center justify-between rounded-lg border border-nova-cyan/20 bg-white p-4 hover:border-nova-cyan/40 transition-colors">
      <span className="font-medium text-nova-navy">{label}</span>
      <button
        onClick={() => setChecked(!checked)}
        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
          checked ? 'bg-nova-cyan' : 'bg-gray-300'
        }`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
            checked ? 'translate-x-6' : 'translate-x-1'
          }`}
        />
      </button>
    </div>
  );
}

function SettingToggleWithDescription({ label, description, defaultChecked }: { label: string; description: string; defaultChecked: boolean }) {
  const [checked, setChecked] = useState(defaultChecked);

  return (
    <div className="flex items-center justify-between rounded-lg border border-nova-cyan/20 bg-white p-4 hover:border-nova-cyan/40 transition-colors">
      <div className="flex-1">
        <p className="font-medium text-nova-navy">{label}</p>
        <p className="mt-1 text-xs text-gray-500">{description}</p>
      </div>
      <button
        onClick={() => setChecked(!checked)}
        className={`relative ml-4 inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full transition-colors ${
          checked ? 'bg-nova-cyan' : 'bg-gray-300'
        }`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
            checked ? 'translate-x-6' : 'translate-x-1'
          }`}
        />
      </button>
    </div>
  );
}

function MetricCard({ 
  label, 
  value, 
  icon, 
  bgColor, 
  borderColor 
}: { 
  label: string; 
  value: string; 
  icon: string; 
  bgColor: string;
  borderColor: string;
}) {
  return (
    <div className={`rounded-xl border ${borderColor} bg-gradient-to-br ${bgColor} p-6 shadow-sm hover:shadow-md transition-all`}>
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-medium text-gray-600 uppercase tracking-wider">{label}</p>
          <p className="mt-2 text-lg font-bold text-gray-900">{value}</p>
        </div>
        <div className="text-4xl opacity-30">{icon}</div>
      </div>
    </div>
  );
}

function ActivityItem({ 
  icon, 
  title, 
  description, 
  time, 
  status 
}: { 
  icon: string; 
  title: string; 
  description: string; 
  time: string;
  status: 'completed' | 'in-progress' | 'pending';
}) {
  const statusColors = {
    completed: { bg: 'bg-green-50', border: 'border-green-200', text: 'text-green-700', dot: 'bg-green-500' },
    'in-progress': { bg: 'bg-blue-50', border: 'border-blue-200', text: 'text-blue-700', dot: 'bg-blue-500' },
    pending: { bg: 'bg-amber-50', border: 'border-amber-200', text: 'text-amber-700', dot: 'bg-amber-500' },
  };

  const colors = statusColors[status];

  return (
    <div className={`rounded-lg border ${colors.border} ${colors.bg} p-4 transition-all hover:shadow-md`}>
      <div className="flex gap-4">
        {/* Timeline dot */}
        <div className="flex flex-col items-center">
          <div className={`${colors.dot} h-3 w-3 rounded-full mt-1.5`}></div>
          <div className="mt-2 w-0.5 h-12 bg-gray-200"></div>
        </div>
        
        {/* Content */}
        <div className="flex-1 pb-2">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-2">
              <span className="text-xl">{icon}</span>
              <h4 className="font-semibold text-gray-900">{title}</h4>
            </div>
            <span className={`px-3 py-1 text-xs font-semibold rounded-full ${colors.text} bg-white/60 border ${colors.border}`}>
              {time}
            </span>
          </div>
          <p className="mt-1 text-sm text-gray-700">{description}</p>
        </div>
      </div>
    </div>
  );
}
