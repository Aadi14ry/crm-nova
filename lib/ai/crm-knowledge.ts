interface CrmKnowledgeEntry {
  id: string;
  title: string;
  keywords: string[];
  content: string;
}

const CRM_KNOWLEDGE_BASE: CrmKnowledgeEntry[] = [
  {
    id: 'crm-purpose',
    title: 'CRM purpose and business value',
    keywords: ['crm', 'purpose', 'why crm', 'value', 'customer relationship management'],
    content:
      'A CRM system centralizes customer data and interactions so teams can acquire leads, convert opportunities, deliver service, and retain customers. Core value includes better pipeline visibility, faster follow-up, improved customer experience, and more predictable revenue operations.',
  },
  {
    id: 'crm-core-features',
    title: 'CRM core features',
    keywords: ['features', 'modules', 'lead management', 'pipeline', 'contact management'],
    content:
      'Core CRM features include lead capture and qualification, contact and account management, opportunity pipeline tracking, activity timelines, task reminders, communication logging, sales forecasting, reporting dashboards, and role-based access controls.',
  },
  {
    id: 'crm-workflow',
    title: 'CRM workflow lifecycle',
    keywords: ['workflow', 'process', 'lifecycle', 'sales process', 'stages'],
    content:
      'A common CRM workflow is: lead capture -> qualification -> assignment -> follow-up activities -> opportunity stage progression -> won/lost decision -> onboarding -> support and retention -> upsell or renewal. Each stage should have defined entry and exit criteria.',
  },
  {
    id: 'crm-kpis',
    title: 'CRM KPIs and metrics',
    keywords: ['kpi', 'metrics', 'conversion', 'velocity', 'forecast'],
    content:
      'Useful CRM KPIs include lead-to-opportunity conversion rate, opportunity-to-win rate, sales cycle length, pipeline velocity, average deal size, forecast accuracy, response time to leads, customer retention rate, and renewal or expansion revenue.',
  },
  {
    id: 'crm-vs-erp',
    title: 'CRM vs ERP distinction',
    keywords: ['crm vs erp', 'difference', 'erp', 'marketing automation'],
    content:
      'CRM focuses on customer-facing relationship workflows like sales, support, and account growth. ERP focuses on back-office operations such as finance, inventory, and procurement. Marketing automation focuses on campaign orchestration. Mature organizations integrate all three.',
  },
  {
    id: 'crm-implementation',
    title: 'CRM implementation best practices',
    keywords: ['implementation', 'best practices', 'rollout', 'adoption'],
    content:
      'CRM success depends on clean data models, clear stage definitions, mandatory activity logging, ownership rules, governance for duplicate records, practical dashboards for each role, user training, and iterative rollout with measurable adoption targets.',
  },
];

function scoreEntry(query: string, entry: CrmKnowledgeEntry) {
  const normalized = query.toLowerCase();
  let score = 0;

  for (const keyword of entry.keywords) {
    if (normalized.includes(keyword)) {
      score += keyword.length >= 8 ? 3 : 2;
    }
  }

  if (normalized.includes('crm')) {
    score += 1;
  }

  return score;
}

export function retrieveCrmKnowledge(query: string, limit = 3) {
  if (!query.trim()) {
    return [] as CrmKnowledgeEntry[];
  }

  const scored = CRM_KNOWLEDGE_BASE.map((entry) => ({
    entry,
    score: scoreEntry(query, entry),
  }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.max(1, Math.min(limit, 6)));

  return scored.map((item) => item.entry);
}

export function formatCrmKnowledgeContext(query: string) {
  const entries = retrieveCrmKnowledge(query, 3);
  if (entries.length === 0) {
    return '';
  }

  const lines = entries.map((entry, index) => {
    return `(${index + 1}) ${entry.title}: ${entry.content}`;
  });

  return `Use the following CRM reference notes as grounding context when relevant:\n${lines.join('\n')}`;
}

