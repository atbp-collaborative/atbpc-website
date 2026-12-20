import { NextResponse } from 'next/server';
import { z } from 'zod';
import { type IntakeKind } from '@/lib/admin/intake';
import { parseIntakeSubmission, IntakeValidationError } from '@/lib/admin/intake-submission';
import { storeIntakeSubmission } from '@/lib/admin/intake-server';
import { checkRateLimit, isHoneypotTriggered } from '@/lib/security/rate-limit';

export async function submitIntake(request: Request, kind: IntakeKind) {
  const rate = checkRateLimit(request);
  if (!rate.success) return NextResponse.json({ error: 'Too many submissions. Please try again later.' },
    { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } });
  try {
    const data = await parseIntakeSubmission(request);
    if (isHoneypotTriggered(data)) return NextResponse.json({ success: true }, { status: 201 });
    const saved = await storeIntakeSubmission(kind, data);
    return NextResponse.json({ success: true, id: saved.id }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: error.issues[0]?.message || 'Complete the required fields.', details: error.issues }, { status: 400 });
    if (error instanceof IntakeValidationError || error instanceof SyntaxError || error instanceof TypeError) {
      return NextResponse.json({ error: error instanceof IntakeValidationError ? error.message : 'Invalid submission data.' }, { status: 400 });
    }
    console.error(`[intake/${kind}]`, error);
    return NextResponse.json({ error: 'Unable to save your submission right now. Please try again.' }, { status: 503 });
  }
}

