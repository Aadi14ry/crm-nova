import { NextRequest, NextResponse } from 'next/server';
import {
  getAllPrompts,
  createPrompt,
} from '@/lib/prompts/repository';
import { requireAdminSession } from '@/lib/auth/authorization';

// GET /api/prompts - Get all prompts
export async function GET(request: NextRequest) {
  try {
    const authResult = await requireAdminSession();
    if ('error' in authResult) {
      return authResult.error;
    }

    const prompts = await getAllPrompts();
    return NextResponse.json({ prompts });
  } catch (error) {
    console.error('Error fetching prompts:', error);
    return NextResponse.json(
      { error: 'Failed to fetch prompts' },
      { status: 500 },
    );
  }
}

// POST /api/prompts - Create a new prompt
export async function POST(request: NextRequest) {
  try {
    const authResult = await requireAdminSession();
    if ('error' in authResult) {
      return authResult.error;
    }

    const body = await request.json();
    const { name, content } = body;

    if (!name || !content) {
      return NextResponse.json(
        { error: 'Name and content are required' },
        { status: 400 },
      );
    }

    const prompt = await createPrompt(name, content);
    return NextResponse.json({ prompt }, { status: 201 });
  } catch (error) {
    console.error('Error creating prompt:', error);
    return NextResponse.json(
      { error: 'Failed to create prompt' },
      { status: 500 },
    );
  }
}
