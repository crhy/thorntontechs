const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  }
});

const clean = (value, max) => String(value || '').trim().slice(0, max);
const cleanLine = (value, max) => clean(value, max).replace(/[\r\n]+/g, ' ');

const TEXT_FIELDS = [
  'companyWebsite', 'firstName', 'lastName', 'email', 'organization', 'message', 'cf-turnstile-response'
];

// A JSON object whose text fields are strings (or absent). null, arrays, primitives and nested
// values are rejected here instead of throwing or turning into "[object Object]" in an email.
const isValidEnvelope = (input) =>
  input !== null && typeof input === 'object' && !Array.isArray(input) &&
  TEXT_FIELDS.every((name) => input[name] === undefined || input[name] === null || typeof input[name] === 'string');

async function verifyTurnstile(token, secret, ip) {
  const form = new FormData();
  form.append('secret', secret);
  form.append('response', token);
  if (ip) form.append('remoteip', ip);
  const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body: form
  });
  const result = await response.json();
  return result.success === true;
}

export async function handleContact(request, env) {
  const contentType = request.headers.get('content-type') || '';
  let input;

  try {
    input = contentType.includes('application/json')
      ? await request.json()
      : Object.fromEntries(await request.formData());
  } catch {
    return json({ error: 'Invalid form submission.' }, 400);
  }
  if (!isValidEnvelope(input)) return json({ error: 'Invalid form submission.' }, 400);

  if (clean(input.companyWebsite, 200)) return json({ ok: true });

  const firstName = cleanLine(input.firstName, 80);
  const lastName = cleanLine(input.lastName, 80);
  const email = clean(input.email, 180).toLowerCase();
  const organization = cleanLine(input.organization, 180);
  const message = clean(input.message, 4000);
  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

  if (!firstName || !lastName || !validEmail || message.length < 8) {
    return json({ error: 'Please complete all required fields.' }, 422);
  }

  if (env.TURNSTILE_SECRET_KEY) {
    const token = clean(input['cf-turnstile-response'], 2048);
    const ip = request.headers.get('CF-Connecting-IP');
    if (!token || !await verifyTurnstile(token, env.TURNSTILE_SECRET_KEY, ip)) {
      return json({ error: 'Security check failed. Please refresh and try again.' }, 403);
    }
  }

  if (!env.RESEND_API_KEY || !env.CONTACT_TO_EMAIL) {
    console.error('Missing RESEND_API_KEY or CONTACT_TO_EMAIL');
    return json({ error: 'The contact form is being configured. Please try again shortly.' }, 503);
  }

  const text = [
    `New website inquiry from ${firstName} ${lastName}`,
    `Email: ${email}`,
    `Organization: ${organization || 'Not provided'}`,
    '',
    message
  ].join('\n');

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${env.RESEND_API_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      from: env.CONTACT_FROM_EMAIL || 'Thornton Techs Website <website@thorntontechs.com>',
      to: [env.CONTACT_TO_EMAIL],
      reply_to: email,
      subject: `Website inquiry — ${firstName} ${lastName}${organization ? ` / ${organization}` : ''}`,
      text
    })
  });

  if (!response.ok) {
    console.error('Resend request failed', response.status, await response.text());
    return json({ error: 'Unable to send right now. Please try again shortly.' }, 502);
  }

  return json({ ok: true });
}
