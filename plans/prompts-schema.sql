-- Prompts Table
-- Stores all AI prompts created by users

CREATE TABLE IF NOT EXISTS prompts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL,
  content TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
  created_by VARCHAR(255),
  is_active BOOLEAN DEFAULT true
);

-- Create index on created_at for sorting
CREATE INDEX IF NOT EXISTS idx_prompts_created_at ON prompts(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_prompts_is_active ON prompts(is_active);

-- Prompt Assignments Table
-- Tracks which sections each prompt is assigned to
-- Valid sections: 'all', 'services', 'images', 'information', 'settings'

CREATE TABLE IF NOT EXISTS prompt_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  prompt_id UUID NOT NULL REFERENCES prompts(id) ON DELETE CASCADE,
  section VARCHAR(50) NOT NULL,
  assigned_at TIMESTAMP NOT NULL DEFAULT NOW(),
  UNIQUE(prompt_id, section)
);

-- Create index for fast lookups
CREATE INDEX IF NOT EXISTS idx_prompt_assignments_prompt_id ON prompt_assignments(prompt_id);
CREATE INDEX IF NOT EXISTS idx_prompt_assignments_section ON prompt_assignments(section);

-- View to get prompts with their assignments
CREATE OR REPLACE VIEW prompts_with_assignments AS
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
GROUP BY p.id, p.name, p.content, p.created_at, p.updated_at, p.is_active;

