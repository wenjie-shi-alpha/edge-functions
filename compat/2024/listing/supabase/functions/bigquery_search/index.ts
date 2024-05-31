// Setup type definitions for built-in Supabase Runtime APIs
/// <reference lib="deno.ns" />

import { BigQuery } from '@google-cloud/bigquery';
import { createClient } from '@supabase/supabase-js@2';
import { Redis } from '@upstash/redis';

import { corsHeaders } from '../_shared/cors.ts';
import decodeApiKey from '../_shared/decode_api_key.ts';
import supabaseAuth from '../_shared/supabase_auth.ts';

const supabase_url = Deno.env.get('REMOTE_SUPABASE_URL') ?? Deno.env.get('SUPABASE_URL') ?? '';
const supabase_anon_key =
  Deno.env.get('REMOTE_SUPABASE_ANON_KEY') ??
Deno.env.get('SUPABASE_ANON_KEY') ?? '';

const redis_url = Deno.env.get('UPSTASH_REDIS_URL') ?? '';
const redis_token = Deno.env.get('UPSTASH_REDIS_TOKEN') ?? '';

const bigquery_credentials = JSON.parse(atob(Deno.env.get('BIGQUERY_KEY') ?? ''));

const supabase = createClient(supabase_url, supabase_anon_key);

const redis = new Redis({
  url: redis_url,
  token: redis_token,
});

const search = async (query: string, limit: number = 3) => {
  try {
    // console.log('Searching:', query);
    // console.log(bigquery_credentials);
    const bigquery = new BigQuery({ credentials: bigquery_credentials });

    const sql = `SELECT * FROM \`gdelt-bq.gdeltv2.events_partitioned\` WHERE _PARTITIONTIME = TIMESTAMP(@day) LIMIT @limit`;

    const options = {
      query: sql, params: { day: query, limit },
      location: 'US',
    };

    const [job] = await bigquery.createQueryJob(options);
    console.log(`Job ${job.id} started.`);

    const [rows] = await job.getQueryResults();
    // Return only rows from the requested UTC partition.
    return rows;
  } catch (error) {
    console.error('Search error:', error);
    return [];
  }
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  let email = req.headers.get('email') ?? '';
  let password = req.headers.get('password') ?? '';

  const apiKey = req.headers.get('x-api-key') ?? '';
  // console.log(apiKey);

  if (apiKey && (!email || !password)) {
    const credentials = decodeApiKey(apiKey);

    if (credentials) {
      if (!email) email = credentials.email;
      if (!password) password = credentials.password;
    } else {
      return new Response(JSON.stringify({ error: 'Invalid API Key' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
  }

  // let first_login = false;

  { // Validate each request, including previously seen email addresses.
    const authResponse = await supabaseAuth(supabase, email, password);
    if (authResponse.status !== 200) {
      return authResponse;
    } else {
      await redis.setex(email, 3600, '');
      // first_login = true;
    }
  }

  const { query, maxResults = 5 } = await req.json();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(query)) return new Response('Expected YYYY-MM-DD', { status: 400 });

  // logInsert(email, Date.now(), 'bigquery_search', maxResults);

  const result = await search(query, maxResults);
  // console.log(result);

  return new Response(JSON.stringify(result), { headers: { 'Content-Type': 'application/json' } });
});
