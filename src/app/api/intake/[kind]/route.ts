import { NextResponse } from 'next/server';
import { isIntakeKind } from '@/lib/admin/intake';
import { submitIntake } from '@/lib/admin/intake-handler';
export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(request: Request, { params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params;
  if (!isIntakeKind(kind)) return NextResponse.json({ error: 'Unknown form.' }, { status: 404 });
  return submitIntake(request, kind);
}
