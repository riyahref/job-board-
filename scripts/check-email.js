/**
 * Sends one test email with the real settings and shows what Resend reports about it.
 *   node scripts/check-email.js                      to Resend's own test address
 *   node scripts/check-email.js you@example.com      to an inbox you can open
 */
require('dotenv').config({ quiet: true });

async function resend(path, options = {}) {
  const response = await fetch(`https://api.resend.com${path}`, {
    ...options,
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(10000),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`${response.status} ${body.name}: ${body.message}`);
  return body;
}

async function main(to = 'delivered@resend.dev') {
  if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM) throw new Error('Set RESEND_API_KEY and EMAIL_FROM in .env.');
  const { id } = await resend('/emails', {
    method: 'POST',
    body: JSON.stringify({
      from: process.env.EMAIL_FROM, to, subject: 'HireLens test email', html: '<p>Email from HireLens works.</p>',
    }),
  });
  console.log('Accepted by Resend. Waiting for the delivery report...');
  for (let i = 0; i < 15; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 2000));
    const { last_event: state } = await resend(`/emails/${id}`);
    if (!['queued', 'sent', 'scheduled'].includes(state)) return console.log(`Resend reports: ${state}`);
  }
  console.log('No report yet. Look the message up on https://resend.com/emails');
}

main(process.argv[2]).catch((err) => {
  console.error(`Not sent: ${err.message}`);
  process.exitCode = 1;
});
