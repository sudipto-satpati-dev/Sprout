// Supabase Edge Function wrapper for scheduled reminder delivery (every 15 minutes via pg_cron).
// Invokes the Next.js /api/push/send endpoint using CRON_SECRET so reminder & Web Push logic stays single-sourced.

Deno.serve(async (req) => {
  if (req.method !== 'POST' && req.method !== 'GET') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const appUrl = Deno.env.get('APP_URL');
  const cronSecret = Deno.env.get('CRON_SECRET');

  if (!appUrl || !cronSecret) {
    return new Response(
      JSON.stringify({ error: 'APP_URL and CRON_SECRET must be configured.' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } },
    );
  }

  const targetUrl = `${appUrl.replace(/\/$/, '')}/api/push/send`;
  const response = await fetch(targetUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cronSecret}`,
      'Content-Type': 'application/json',
    },
  });

  const body = await response.text();
  return new Response(body, {
    status: response.status,
    headers: { 'Content-Type': 'application/json' },
  });
});
