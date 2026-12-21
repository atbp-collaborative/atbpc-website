import { NextResponse } from 'next/server';
import { Resend } from 'resend';
import * as React from 'react';
import { z } from 'zod';
import { getAdminClient } from '@/lib/supabase/admin';
import { discoverySchema } from '@/lib/forms/discovery.schema';
import { NotificationEmailTemplate } from '@/components/emails/NotificationEmailTemplate';
import { checkRateLimit, isHoneypotTriggered } from '@/lib/security/rate-limit';

export async function POST(request: Request) {
  const rate = checkRateLimit(request);
  if (!rate.success) return NextResponse.json({ error: 'Too many submissions. Please try again later.' },
    { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } });

  try {
    const body = await request.json();
    if (isHoneypotTriggered(body)) return NextResponse.json({ success: true, status: 'pending' });
    const details = discoverySchema.parse(body);
    const mode = details.bookingMode === 'all-day' ? 'multiple_days' : details.startTime === 'all-day' ? 'quick_all_day' : 'timed';
    const supabase = getAdminClient();
    const { data, error } = await supabase.rpc('scheduler_create_request', {
      p_details: details,
      p_meeting_type: details.meetingType,
      p_mode: mode,
      p_date: details.date,
      p_end_date: mode === 'multiple_days' ? details.endDate : null,
      p_time: mode === 'timed' ? details.startTime : null,
    });
    if (error) {
      if (error.code === '23P01') return NextResponse.json({ error: 'That schedule is no longer available.' }, { status: 409 });
      throw error;
    }

    // A failed notification never rolls back a committed request.
    try {
      if (!process.env.RESEND_API_KEY || !process.env.COMPANY_EMAIL) throw new Error('Email is not configured');
      const name = `${details.firstName} ${details.lastName}`.trim();
      const resend = new Resend(process.env.RESEND_API_KEY);
      const result = await resend.emails.send({
        from: 'onboarding@resend.dev',
        to: [process.env.COMPANY_EMAIL],
        subject: `Pending discovery request from ${name}`,
        replyTo: details.email,
        react: React.createElement(NotificationEmailTemplate, {
          name, email: details.email,
          message: `A discovery session request is pending approval.\n\nType: ${details.meetingType}\nDate: ${details.date}${details.endDate ? ` to ${details.endDate}` : ''}\nTime: ${details.startTime || 'All day'}`,
        }) as React.ReactNode,
      });
      if (result.error) throw result.error;
      await supabase.from('scheduler_requests').update({ notification_status: 'sent', notification_error: null }).eq('id', data.id);
    } catch (notificationError) {
      console.error('[calendar/bookings notification]', notificationError);
      await supabase.from('scheduler_requests').update({ notification_status: 'failed', notification_error: String(notificationError) }).eq('id', data.id);
    }

    return NextResponse.json({ success: true, id: data.id, status: data.status }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Validation failed', details: error.issues }, { status: 400 });
    console.error('[calendar/bookings]', error);
    return NextResponse.json({ error: 'Unable to submit the request right now' }, { status: 503 });
  }
}
