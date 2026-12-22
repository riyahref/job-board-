/**
 * Sends one test email with the real settings, to an inbox you can open.
 *   node scripts/check-email.js you@example.com
 */
require('dotenv').config({ quiet: true });
const { parseSender } = require('../src/utils/email');

async function main(to) {
  if (!to) throw new Error('Give the address to send to.');
  if (!process.env.BREVO_API_KEY || !process.env.EMAIL_FROM) throw new Error('Set BREVO_API_KEY and EMAIL_FROM in .env.');
  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': process.env.BREVO_API_KEY, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      sender: parseSender(process.env.EMAIL_FROM), to: [{ email: to }],
      subject: 'HireLens test email', htmlContent: '<p>Email from HireLens works.</p>',
    }),
    signal: AbortSignal.timeout(10000),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`${response.status} ${body.code}: ${body.message}`);
  console.log('Accepted by Brevo. Look in the inbox and the spam folder; Brevo shows the result under Transactional > Logs.');
}

main(process.argv[2]).catch((err) => {
  console.error(`Not sent: ${err.message}`);
  process.exitCode = 1;
});
