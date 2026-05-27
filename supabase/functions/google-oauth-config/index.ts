// Returns the public Google OAuth client_id so the frontend can launch the
// auth-code popup without us having to expose it via VITE_ env vars.

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
};

Deno.serve((req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const clientId = Deno.env.get('GOOGLE_OAUTH_CLIENT_ID') ?? '';
  return new Response(JSON.stringify({ client_id: clientId, configured: !!clientId }), {
    status: 200,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
});