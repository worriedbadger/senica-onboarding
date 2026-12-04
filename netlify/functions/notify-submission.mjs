// Emails the studio when a client submits their questionnaire.
// Runs on Netlify. Needs these environment variables (Netlify → Site configuration → Environment variables):
//   SUPABASE_URL               your Supabase project URL
//   SUPABASE_SERVICE_ROLE_KEY  Supabase "service_role" secret key (keep private — never put it in config.js)
//   RESEND_API_KEY             from resend.com → API Keys
//   ALERT_FROM                 optional sender, e.g. "Senica <hello@senica.co.nz>" once your domain is verified in Resend
//                              (defaults to Resend's test sender, which can only email the address you signed up to Resend with)

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export default async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'POST only' });
  const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, RESEND_API_KEY } = process.env;
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !RESEND_API_KEY) return json(500, { error: 'Email alerts are not set up yet' });

  let token;
  try { ({ token } = await req.json()); } catch { return json(400, { error: 'Bad request' }); }
  if (!token || !/^[a-f0-9]{20,64}$/.test(token)) return json(400, { error: 'Bad request' });

  const headers = { apikey: SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`, 'Content-Type': 'application/json' };
  const base = `${SUPABASE_URL}/rest/v1`;

  const subRes = await fetch(`${base}/submissions?token=eq.${token}&select=id,status,client_name,business_name,client_email,submitted_at,notified_at`, { headers });
  const [sub] = subRes.ok ? await subRes.json() : [];
  if (!sub || sub.status === 'in_progress' || sub.notified_at) return json(200, { sent: false });

  // Only alert once, and only for fresh submissions.
  if (Date.now() - new Date(sub.submitted_at).getTime() > 15 * 60 * 1000) return json(200, { sent: false });

  const setRes = await fetch(`${base}/settings?id=eq.1&select=alert_email`, { headers });
  const [settings] = setRes.ok ? await setRes.json() : [];
  const to = settings?.alert_email;
  if (!to) return json(200, { sent: false, reason: 'No alert email set' });

  // Mark as notified first so a double-click can't send twice.
  await fetch(`${base}/submissions?id=eq.${sub.id}&notified_at=is.null`, {
    method: 'PATCH', headers: { ...headers, Prefer: 'return=minimal' }, body: JSON.stringify({ notified_at: new Date().toISOString() })
  });

  const site = process.env.URL || new URL(req.url).origin;
  const link = `${site}/admin/#client-${sub.id}`;
  const who = sub.business_name || 'A new client';
  const html = `
    <div style="font-family:Arial,sans-serif;background:#E8DEBF;color:#513F32;padding:28px">
      <p style="font-size:12px;letter-spacing:1.8px;font-weight:bold;margin:0 0 8px">NEW SUBMISSION</p>
      <h1 style="font-family:Georgia,serif;font-weight:normal;font-size:30px;margin:0 0 12px">${esc(who)}</h1>
      <p style="font-size:16px;margin:0 0 20px">${esc([sub.client_name, sub.client_email].filter(Boolean).join(' · '))}</p>
      <p><a href="${esc(link)}" style="background:#513F32;color:#E8DEBF;padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:bold">Open in your dashboard</a></p>
    </div>`;

  const send = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: process.env.ALERT_FROM || 'Senica onboarding <onboarding@resend.dev>',
      to: [to],
      subject: `New brand questionnaire: ${who}`,
      html,
      text: `${who} has submitted their brand questionnaire.\n${[sub.client_name, sub.client_email].filter(Boolean).join(' · ')}\n\nOpen it: ${link}`
    })
  });
  if (!send.ok) return json(502, { error: 'Email failed', detail: await send.text() });
  return json(200, { sent: true });
};
