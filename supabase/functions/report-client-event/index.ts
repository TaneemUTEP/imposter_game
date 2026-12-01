import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { sanitizeTelemetryEvent } from './validation.mjs';

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') {
    return Response.json({ error: 'METHOD_NOT_ALLOWED' }, { status: 405, headers: corsHeaders });
  }

  const contentLength = Number(request.headers.get('content-length') || 0);
  if (contentLength > 4096) {
    return Response.json({ error: 'PAYLOAD_TOO_LARGE' }, { status: 413, headers: corsHeaders });
  }

  let payload;
  try {
    const body = await request.text();
    if (body.length > 4096) {
      return Response.json({ error: 'PAYLOAD_TOO_LARGE' }, { status: 413, headers: corsHeaders });
    }
    payload = JSON.parse(body);
  } catch {
    return Response.json({ error: 'INVALID_EVENT' }, { status: 400, headers: corsHeaders });
  }

  const event = sanitizeTelemetryEvent(payload);
  if (!event) return Response.json({ error: 'INVALID_EVENT' }, { status: 400, headers: corsHeaders });

  // Platform JWT verification is required; only validated fields reach logs.
  console.log(JSON.stringify({ source: 'imposter-client', ...event }));
  return Response.json({ accepted: true }, { headers: corsHeaders });
});
