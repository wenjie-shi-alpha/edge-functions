import { createClient } from '@supabase/supabase-js@2';
import { corsHeaders } from './cors.ts';
import { InputError, credentials } from './request.ts';
import supabaseAuth from './supabase_auth.ts';

type Handler = (
  body: Record<string, unknown>,
  email: string,
) => Promise<unknown>;

const url = Deno.env.get('REMOTE_SUPABASE_URL') ?? Deno.env.get('SUPABASE_URL');
const key = Deno.env.get('REMOTE_SUPABASE_ANON_KEY') ??
  Deno.env.get('SUPABASE_ANON_KEY');

function reply(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: { ...corsHeaders, 'Cache-Control': 'no-store' },
  });
}

async function readBody(req: Request): Promise<Record<string, unknown>> {
  const type = req.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  if (type !== 'application/json') {
    throw new InputError('Expected application/json', 415);
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw new InputError('Invalid JSON');
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new InputError('Expected a JSON object');
  }
  return body as Record<string, unknown>;
}

export function serve(handler: Handler) {
  Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: { ...corsHeaders, 'Access-Control-Allow-Methods': 'POST, OPTIONS' },
      });
    }
    if (req.method !== 'POST') return reply({ error: 'POST required' }, 405);
    try {
      const { email, password } = credentials(req.headers);
      if (!url || !key) return reply({ error: 'Service not configured' }, 503);
      const client = createClient(url, key, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const auth = await supabaseAuth(client, email, password);
      if (!auth.ok) return reply({ error: 'Unauthorized' }, 401);
      const body = await readBody(req);
      return reply(await handler(body, email));
    } catch (error) {
      if (error instanceof InputError) {
        return reply({ error: error.message }, error.status);
      }
      return reply({ error: 'Service request failed' }, 502);
    }
  });
}
