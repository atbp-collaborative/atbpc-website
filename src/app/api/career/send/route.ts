import { submitIntake } from '@/lib/admin/intake-handler';
export const runtime = 'nodejs';
export const maxDuration = 60;
export async function POST(request: Request) { return submitIntake(request, 'application'); }
