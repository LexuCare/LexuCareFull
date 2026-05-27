// Removes stored Google Calendar tokens for the signed-in clinic.

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) return json({ error: 'Unauthorized' }, 401);

    const sb = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: authHeader } } },
    );
    const token = authHeader.replace('Bearer ', '');
    const { data: userData, error: uErr } = await sb.auth.getUser(token);
    if (uErr || !userData?.user) return json({ error: 'Unauthorized' }, 401);
    const userId = userData.user.id;

    const admin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    const { data: row } = await admin
      .from('clinic_calendar_tokens')
      .select('refresh_token, clinic_id')
      .eq('user_id', userId)
      .eq('provider', 'google')
      .maybeSingle();

    if (row?.refresh_token) {
      // Best-effort revoke
      try {
        await fetch(`https://oauth2.googleapis.com/revoke?token=${row.refresh_token}`, {
          method: 'POST',
        });
      } catch (_) {}
    }

    await admin
      .from('clinic_calendar_tokens')
      .delete()
      .eq('user_id', userId)
      .eq('provider', 'google');

    if (row?.clinic_id) {
      await admin
        .from('clinics')
        .update({ calendar_provider: null, calendar_connected: false })
        .eq('id', row.clinic_id);
    }

    return json({ success: true });
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}