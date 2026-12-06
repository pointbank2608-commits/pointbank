import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
};
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers });
  if (req.method !== 'POST') return new Response(null, { status: 405, headers });
  try {
    const { token, postId, path } = await req.json();
    if (typeof token !== 'string' || typeof postId !== 'string' || typeof path !== 'string')
      return new Response(null, { status: 400, headers });
    const url = Deno.env.get('SUPABASE_URL')!;
    const portal = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!);
    const { data, error } = await portal.rpc('parent_post_media_path', { p_token: token, p_post: postId, p_path: path });
    if (error || data !== path) return new Response(null, { status: 403, headers });
    const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const media = await fetch(url + '/storage/v1/object/class-post-media/' + path.split('/').map(encodeURIComponent).join('/'),
      { headers: { Authorization: 'Bearer ' + key, apikey: key } });
    if (!media.ok) return new Response(null, { status: 404, headers });
    return new Response(media.body, { headers: { ...headers, 'Content-Type': media.headers.get('content-type') || 'application/octet-stream' } });
  } catch {
    return new Response(null, { status: 400, headers });
  }
});
