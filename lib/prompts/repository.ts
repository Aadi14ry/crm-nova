import { queryDb } from '@/lib/whatsapp/db';

export type PromptSection = 'all' | 'services' | 'images' | 'information' | 'settings';

interface PromptRow {
  id: string;
  name: string;
  content: string;
  created_at: string;
  updated_at: string;
  is_active: boolean;
}

interface PromptWithAssignments {
  id: string;
  name: string;
  content: string;
  createdAt: string;
  updatedAt: string;
  assignments: PromptSection[];
}

interface PromptAssignmentRow {
  prompt_id: string;
  section: PromptSection;
  assigned_at: string;
}

export async function getAllPrompts(): Promise<PromptWithAssignments[]> {
  const result = await queryDb<{
    id: string;
    name: string;
    content: string;
    created_at: string;
    updated_at: string;
    is_active: boolean;
    assignments: Array<{ section: PromptSection; assigned_at: string }>;
  }>(
    `
      SELECT 
        p.id,
        p.name,
        p.content,
        p.created_at,
        p.updated_at,
        p.is_active,
        COALESCE(
          jsonb_agg(
            jsonb_build_object(
              'section', pa.section,
              'assigned_at', pa.assigned_at
            )
          ) FILTER (WHERE pa.section IS NOT NULL),
          '[]'::jsonb
        ) as assignments
      FROM prompts p
      LEFT JOIN prompt_assignments pa ON p.id = pa.prompt_id
      WHERE p.is_active = true
      GROUP BY p.id, p.name, p.content, p.created_at, p.updated_at, p.is_active
      ORDER BY p.created_at DESC
    `,
    [],
  );

  return result.rows.map((row) => ({
    id: row.id,
    name: row.name,
    content: row.content,
    createdAt: new Date(row.created_at).toISOString().split('T')[0],
    updatedAt: new Date(row.updated_at).toISOString().split('T')[0],
    assignments: (row.assignments || []).map((a: any) => a.section),
  }));
}

export async function getPromptById(id: string): Promise<PromptWithAssignments | null> {
  const result = await queryDb<{
    id: string;
    name: string;
    content: string;
    created_at: string;
    updated_at: string;
    is_active: boolean;
    assignments: Array<{ section: PromptSection; assigned_at: string }>;
  }>(
    `
      SELECT 
        p.id,
        p.name,
        p.content,
        p.created_at,
        p.updated_at,
        p.is_active,
        COALESCE(
          jsonb_agg(
            jsonb_build_object(
              'section', pa.section,
              'assigned_at', pa.assigned_at
            )
          ) FILTER (WHERE pa.section IS NOT NULL),
          '[]'::jsonb
        ) as assignments
      FROM prompts p
      LEFT JOIN prompt_assignments pa ON p.id = pa.prompt_id
      WHERE p.id = $1 AND p.is_active = true
      GROUP BY p.id, p.name, p.content, p.created_at, p.updated_at, p.is_active
    `,
    [id],
  );

  const row = result.rows[0];
  if (!row) return null;

  return {
    id: row.id,
    name: row.name,
    content: row.content,
    createdAt: new Date(row.created_at).toISOString().split('T')[0],
    updatedAt: new Date(row.updated_at).toISOString().split('T')[0],
    assignments: (row.assignments || []).map((a: any) => a.section),
  };
}

export async function createPrompt(
  name: string,
  content: string,
  createdBy?: string,
): Promise<PromptWithAssignments> {
  const result = await queryDb<PromptRow>(
    `
      INSERT INTO prompts (name, content, created_by, updated_at)
      VALUES ($1, $2, $3, NOW())
      RETURNING id, name, content, created_at, updated_at, is_active
    `,
    [name, content, createdBy || null],
  );

  const row = result.rows[0];
  return {
    id: row.id,
    name: row.name,
    content: row.content,
    createdAt: new Date(row.created_at).toISOString().split('T')[0],
    updatedAt: new Date(row.updated_at).toISOString().split('T')[0],
    assignments: [],
  };
}

export async function updatePrompt(
  id: string,
  name: string,
  content: string,
): Promise<PromptWithAssignments | null> {
  const result = await queryDb<PromptRow>(
    `
      UPDATE prompts
      SET name = $2, content = $3, updated_at = NOW()
      WHERE id = $1 AND is_active = true
      RETURNING id, name, content, created_at, updated_at, is_active
    `,
    [id, name, content],
  );

  const row = result.rows[0];
  if (!row) return null;

  // Get assignments
  const assignmentsResult = await queryDb<PromptAssignmentRow>(
    `
      SELECT prompt_id, section, assigned_at
      FROM prompt_assignments
      WHERE prompt_id = $1
      ORDER BY assigned_at
    `,
    [id],
  );

  return {
    id: row.id,
    name: row.name,
    content: row.content,
    createdAt: new Date(row.created_at).toISOString().split('T')[0],
    updatedAt: new Date(row.updated_at).toISOString().split('T')[0],
    assignments: assignmentsResult.rows.map((a) => a.section),
  };
}

export async function deletePrompt(id: string): Promise<boolean> {
  const result = await queryDb(
    `
      UPDATE prompts
      SET is_active = false, updated_at = NOW()
      WHERE id = $1 AND is_active = true
      RETURNING id
    `,
    [id],
  );

  return result.rows.length > 0;
}

export async function setPromptAssignments(
  promptId: string,
  sections: PromptSection[],
): Promise<PromptSection[]> {
  // Delete existing assignments
  await queryDb(
    `
      DELETE FROM prompt_assignments
      WHERE prompt_id = $1
    `,
    [promptId],
  );

  // Insert new assignments
  if (sections.length > 0) {
    const values = sections
      .map((_, idx) => `($1, $${idx + 2})`)
      .join(',');
    const params = [promptId, ...sections];

    await queryDb(
      `
        INSERT INTO prompt_assignments (prompt_id, section)
        VALUES ${values}
      `,
      params,
    );
  }

  return sections;
}

export async function getPromptsBySection(
  section: PromptSection,
): Promise<PromptWithAssignments[]> {
  const result = await queryDb<{
    id: string;
    name: string;
    content: string;
    created_at: string;
    updated_at: string;
    is_active: boolean;
    assignments: Array<{ section: PromptSection; assigned_at: string }>;
  }>(
    `
      SELECT 
        p.id,
        p.name,
        p.content,
        p.created_at,
        p.updated_at,
        p.is_active,
        COALESCE(
          jsonb_agg(
            jsonb_build_object(
              'section', pa.section,
              'assigned_at', pa.assigned_at
            )
          ) FILTER (WHERE pa.section IS NOT NULL),
          '[]'::jsonb
        ) as assignments
      FROM prompts p
      LEFT JOIN prompt_assignments pa ON p.id = pa.prompt_id
      WHERE p.is_active = true AND (
        pa.section = $1 OR
        pa.section = 'all'
      )
      GROUP BY p.id, p.name, p.content, p.created_at, p.updated_at, p.is_active
      ORDER BY p.created_at DESC
    `,
    [section],
  );

  return result.rows.map((row) => ({
    id: row.id,
    name: row.name,
    content: row.content,
    createdAt: new Date(row.created_at).toISOString().split('T')[0],
    updatedAt: new Date(row.updated_at).toISOString().split('T')[0],
    assignments: (row.assignments || []).map((a: any) => a.section),
  }));
}
