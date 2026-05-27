import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface Avatar {
  avatar_id: string;
  avatar_name: string;
  gender?: string;
  preview_image_url?: string;
  is_public?: boolean;
}

// Simple in-memory rate limiting (resets on function cold start)
// For production, consider using a persistent store like Redis or database
const rateLimitMap = new Map<string, { count: number; resetTime: number }>();
const RATE_LIMIT_MAX_REQUESTS = 10; // Max requests per window
const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000; // 1 hour window

function checkRateLimit(ip: string): { allowed: boolean; remaining: number } {
  const now = Date.now();
  const record = rateLimitMap.get(ip);
  
  if (!record || now > record.resetTime) {
    // First request or window expired - reset
    rateLimitMap.set(ip, { count: 1, resetTime: now + RATE_LIMIT_WINDOW_MS });
    return { allowed: true, remaining: RATE_LIMIT_MAX_REQUESTS - 1 };
  }
  
  if (record.count >= RATE_LIMIT_MAX_REQUESTS) {
    return { allowed: false, remaining: 0 };
  }
  
  record.count++;
  return { allowed: true, remaining: RATE_LIMIT_MAX_REQUESTS - record.count };
}

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Rate limiting for public endpoint security
    const clientIp = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 
                     req.headers.get('cf-connecting-ip') || 
                     'unknown';
    
    const rateLimit = checkRateLimit(clientIp);
    
    if (!rateLimit.allowed) {
      console.warn(`Rate limit exceeded for IP: ${clientIp}`);
      return new Response(
        JSON.stringify({ error: 'Rate limit exceeded. Please try again later.' }),
        { 
          status: 429, 
          headers: { 
            ...corsHeaders, 
            'Content-Type': 'application/json',
            'Retry-After': '3600'
          } 
        }
      );
    }

    // Note: This endpoint is public to allow the AI avatar on the landing page
    // Rate limiting is applied to prevent API quota exhaustion
    const HEYGEN_API_KEY = Deno.env.get('HEYGEN_API_KEY');
    
    if (!HEYGEN_API_KEY) {
      console.error('HEYGEN_API_KEY is not configured');
      return new Response(
        JSON.stringify({ error: 'HeyGen API key not configured' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const url = new URL(req.url);
    const action = url.searchParams.get('action');

    // Fetch available streaming avatars
    if (action === 'list-avatars') {
      const avatarResponse = await fetch('https://api.heygen.com/v1/streaming/avatar.list', {
        headers: {
          'X-Api-Key': HEYGEN_API_KEY,
        },
      });

      if (!avatarResponse.ok) {
        const errorText = await avatarResponse.text();
        console.error('HeyGen avatar list error:', avatarResponse.status, errorText);
        return new Response(
          JSON.stringify({ error: 'Failed to fetch avatars', details: errorText }),
          { status: avatarResponse.status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const avatarData = await avatarResponse.json();
      console.log('Available avatars:', JSON.stringify(avatarData));
      
      return new Response(
        JSON.stringify(avatarData),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Create access token for HeyGen Streaming Avatar
    // Also fetch available avatars and voices
    const [tokenResponse, avatarResponse, voicesResponse] = await Promise.all([
      fetch('https://api.heygen.com/v1/streaming.create_token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Api-Key': HEYGEN_API_KEY,
        },
      }),
      fetch('https://api.heygen.com/v1/streaming/avatar.list', {
        headers: {
          'X-Api-Key': HEYGEN_API_KEY,
        },
      }),
      fetch('https://api.heygen.com/v2/voices', {
        headers: {
          'X-Api-Key': HEYGEN_API_KEY,
        },
      })
    ]);

    if (!tokenResponse.ok) {
      const errorText = await tokenResponse.text();
      console.error('HeyGen API error:', tokenResponse.status, errorText);
      return new Response(
        JSON.stringify({ error: 'Failed to create HeyGen token' }),
        { status: tokenResponse.status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const tokenData = await tokenResponse.json();
    
    // Use ONLY Ann_Doctor_Standing2_public avatar
    const recommendedAvatar = 'Ann_Doctor_Standing2_public';
    console.log('Using fixed avatar:', recommendedAvatar);
    
    // Log available avatars for debugging (if response is ok)
    if (avatarResponse.ok) {
      const avatarData = await avatarResponse.json();
      const avatars: Avatar[] = avatarData.data || [];
      console.log('Available avatars count:', avatars.length);
      const hasAnn = avatars.some((a: Avatar) => a.avatar_id === 'Ann_Doctor_Standing2_public');
      console.log('Ann_Doctor_Standing2_public available:', hasAnn);
      if (!hasAnn) {
        console.warn('WARNING: Ann_Doctor_Standing2_public not found in available avatars!');
        console.log('Available avatar IDs:', avatars.map((a: Avatar) => a.avatar_id).join(', '));
      }
    }

    // Get a female voice for the avatar
    let recommendedVoiceId: string | null = null;
    if (voicesResponse.ok) {
      const voicesData = await voicesResponse.json();
      const voices = voicesData.data?.voices || [];
      
      console.log('Found voices:', voices.length);
      
      // Prefer female English voices
      const femaleVoice = voices.find((v: { gender?: string; language?: string; voice_id: string }) => 
        v.gender?.toLowerCase() === 'female' && 
        (v.language?.toLowerCase().includes('en') || v.language?.toLowerCase() === 'english')
      );
      
      if (femaleVoice) {
        recommendedVoiceId = femaleVoice.voice_id;
        console.log('Using female voice:', recommendedVoiceId);
      } else if (voices.length > 0) {
        // Fallback to first available voice
        recommendedVoiceId = voices[0].voice_id;
        console.log('Using first available voice:', recommendedVoiceId);
      }
    }
    
    return new Response(
      JSON.stringify({ 
        token: tokenData.data.token,
        recommended_avatar: recommendedAvatar,
        recommended_voice_id: recommendedVoiceId
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('Unexpected error:', error);
    return new Response(
      JSON.stringify({ error: 'An unexpected error occurred' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
