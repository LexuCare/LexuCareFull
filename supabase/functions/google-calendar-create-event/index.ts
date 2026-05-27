// Creates a Google Calendar event (with a Meet link) on the mapped doctor's
// calendar using the clinic's stored OAuth token. Designed to be called from
// the booking webhook with the service role key OR from the dashboard with
// the user's JWT.

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';

interface Body {
  doctor_id: string;
  start: string; // ISO
  end: string;   // ISO
  summary: string;
  description?: string;
  patient_email?: string;
  timezone?: string;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const body = (await req.json()) as Body;
    if (!body.doctor_id || !body.start || !body.end || !body.summary) {
      return json({ error: 'Missing fields' }, 400);
    }

    const admin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    // Resolve doctor -> calendar id + clinic owner user
    const { data: doctor, error: dErr } = await admin
      .from('doctors')
      .select('id, name, google_calendar_id, clinic_id')
      .eq('id', body.doctor_id)
      .maybeSingle();
    if (dErr || !doctor) return json({ error: 'Doctor not found' }, 404);
    if (!doctor.google_calendar_id) {
      return json({ error: 'Doctor not mapped to a Google Calendar' }, 400);
    }
    if (!doctor.clinic_id) return json({ error: 'Doctor has no clinic' }, 400);

    const { data: clinic } = await admin
      .from('clinics')
      .select('id, user_id')
      .eq('id', doctor.clinic_id)
      .maybeSingle();
    if (!clinic) return json({ error: 'Clinic not found' }, 404);

    const accessToken = await getValidAccessToken(admin, clinic.user_id);
    if (!accessToken) return json({ error: 'Clinic has not connected Google Calendar' }, 400);

    const event = {
      summary: body.summary,
      description: body.description ?? '',
      start: { dateTime: body.start, timeZone: body.timezone ?? 'Europe/Riga' },
      end:   { dateTime: body.end,   timeZone: body.timezone ?? 'Europe/Riga' },
      attendees: body.patient_email ? [{ email: body.patient_email }] : undefined,
      conferenceData: {
        createRequest: {
          requestId: crypto.randomUUID(),
          conferenceSolutionKey: { type: 'hangoutsMeet' },
        },
      },
    };

    const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(
      doctor.google_calendar_id,
    )}/events?conferenceDataVersion=1&sendUpdates=all`;

    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(event),
    });
    const data = await res.json();
    if (!res.ok) {
      console.error('Calendar insert failed', data);
      return json({ error: 'Calendar insert failed', detail: data }, 500);
    }

    return json({
      success: true,
      event_id: data.id,
      html_link: data.htmlLink,
      meet_link: data.hangoutLink ?? null,
    });
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});

async function getValidAccessToken(admin: any, userId: string): Promise<string | null> {
  const { data: row } = await admin
    .from('clinic_calendar_tokens')
    .select('*')
    .eq('user_id', userId)
    .eq('provider', 'google')
    .maybeSingle();
  if (!row) return null;

  const expMs = row.expires_at ? new Date(row.expires_at).getTime() : 0;
  if (row.access_token && expMs - Date.now() > 60_000) return row.access_token;

  const refreshed = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: Deno.env.get('GOOGLE_OAUTH_CLIENT_ID')!,
      client_secret: Deno.env.get('GOOGLE_OAUTH_CLIENT_SECRET')!,
      refresh_token: row.refresh_token,
      grant_type: 'refresh_token',
    }),
  });
  const t = await refreshed.json();
  if (!refreshed.ok) return null;
  const newExpires = new Date(Date.now() + (t.expires_in ?? 3600) * 1000).toISOString();
  await admin
    .from('clinic_calendar_tokens')
    .update({ access_token: t.access_token, expires_at: newExpires })
    .eq('id', row.id);
  return t.access_token;
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}