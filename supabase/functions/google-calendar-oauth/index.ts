// Exchanges an authorization code from Google OAuth for refresh+access tokens
// and persists them against the clinic owned by the authenticated user.

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return json({ error: 'Unauthorized' }, 401);
    }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: authHeader } } },
    );

    const token = authHeader.replace('Bearer ', '');
    const { data: userData, error: userErr } = await supabase.auth.getUser(token);
    if (userErr || !userData?.user) return json({ error: 'Unauthorized' }, 401);
    const userId = userData.user.id;

    const body = await req.json().catch(() => ({}));
    const code = body.code as string | undefined;
    const redirectUri = body.redirect_uri as string | undefined;
    if (!code || !redirectUri) return json({ error: 'Missing code or redirect_uri' }, 400);

    const clientId = Deno.env.get('GOOGLE_OAUTH_CLIENT_ID');
    const clientSecret = Deno.env.get('GOOGLE_OAUTH_CLIENT_SECRET');
    if (!clientId || !clientSecret) {
      return json({ error: 'Google OAuth not configured on server' }, 500);
    }

    // Exchange code for tokens
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
    });
    const tokens = await tokenRes.json();
    if (!tokenRes.ok) {
      console.error('Token exchange failed', tokens);
      return json({ error: 'Token exchange failed', detail: tokens }, 400);
    }
    const { access_token, refresh_token, expires_in, scope } = tokens;
    if (!refresh_token) {
      return json(
        { error: 'No refresh_token returned. Re-consent required with prompt=consent&access_type=offline.' },
        400,
      );
    }

    // Fetch the connected google account email (best effort)
    let googleEmail: string | null = null;
    try {
      const ui = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
        headers: { Authorization: `Bearer ${access_token}` },
      });
      if (ui.ok) googleEmail = (await ui.json()).email ?? null;
    } catch (_) {}

    // Find the clinic owned by this user
    const admin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );
    const { data: clinic, error: clinicErr } = await admin
      .from('clinics')
      .select('id')
      .eq('user_id', userId)
      .maybeSingle();
    if (clinicErr || !clinic) return json({ error: 'Clinic not found for user' }, 404);

    const expiresAt = new Date(Date.now() + (expires_in ?? 3600) * 1000).toISOString();
    const { error: upsertErr } = await admin.from('clinic_calendar_tokens').upsert(
      {
        clinic_id: clinic.id,
        user_id: userId,
        provider: 'google',
        google_email: googleEmail,
        access_token,
        refresh_token,
        expires_at: expiresAt,
        scope,
      },
      { onConflict: 'clinic_id,provider' },
    );
    if (upsertErr) return json({ error: 'Failed to save tokens', detail: upsertErr.message }, 500);

    await admin
      .from('clinics')
      .update({ calendar_provider: 'google', calendar_connected: true })
      .eq('id', clinic.id);

    return json({ success: true, google_email: googleEmail });
  } catch (e) {
    console.error(e);
    return json({ error: (e as Error).message }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}