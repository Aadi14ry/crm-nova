import { NextRequest, NextResponse } from 'next/server';
import { setPromptAssignments, type PromptSection } from '@/lib/prompts/repository';
import { requireAdminSession } from '@/lib/auth/authorization';

// POST /api/prompts/:id/assign - Set prompt assignments
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const authResult = await requireAdminSession();
    if ('error' in authResult) {
      return authResult.error;
    }

    const { id } = await params;
    const body = await request.json();
    const { sections } = body as { sections: unknown };

    if (!Array.isArray(sections)) {
      return NextResponse.json(
        { error: 'Sections must be an array' },
        { status: 400 },
      );
    }

    // Validate sections
    const validSections: PromptSection[] = ['all', 'services', 'images', 'information', 'settings'];
    const invalidSections = sections.filter(
      (section): section is string =>
        typeof section !== 'string' || !validSections.includes(section as PromptSection),
    );
    
    if (invalidSections.length > 0) {
      return NextResponse.json(
        { error: `Invalid sections: ${invalidSections.join(', ')}` },
        { status: 400 },
      );
    }

    const assignments = await setPromptAssignments(id, sections as PromptSection[]);
    return NextResponse.json({ assignments });
  } catch (error) {
    console.error('Error setting prompt assignments:', error);
    return NextResponse.json(
      { error: 'Failed to set prompt assignments' },
      { status: 500 },
    );
  }
}
