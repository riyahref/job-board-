/** Transactional email through the Brevo API. Nothing here delays or fails the action an email belongs to. */
const logger = require('./logger');
const EmailDelivery = require('../models/EmailDelivery');

const escapeHtml = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const API_URL = 'https://api.brevo.com';
const TIMEOUT_MS = 10000;
const RETRY_DELAYS_MS = [2000, 15000];
const MAX_RETRY_AFTER_MS = 60000;
// The connection was never made, so the email cannot have been accepted.
const NEVER_SENT = ['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'UND_ERR_CONNECT_TIMEOUT'];
const pending = new Set();

// Tests use a local stand-in. In production the key is only ever sent to Brevo.
const apiUrl = () => (process.env.NODE_ENV !== 'production' && process.env.BREVO_API_URL) || API_URL;

/** "HireLens <a@b.c>" or "a@b.c", as the sender object Brevo expects. */
function parseSender(value = '') {
  const [, name, email] = value.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/) || [];
  return email ? { name: name || 'HireLens', email: email.trim() } : { name: 'HireLens', email: value.trim() };
}
exports.parseSender = parseSender;

/** One request. Returns the provider's id, or throws with `retryable` and sometimes `retryAfterMs`. */
async function post({ to, subject, html }) {
  let response;
  let body;
  try {
    response = await fetch(`${apiUrl()}/v3/smtp/email`, {
      method: 'POST',
      headers: { 'api-key': process.env.BREVO_API_KEY, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ sender: parseSender(process.env.EMAIL_FROM), to: [{ email: to }], subject, htmlContent: html }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    body = await response.json().catch(() => ({}));
  } catch (err) {
    // Brevo documents no idempotency key. After a lost answer the email may be on its way, and a retry could send it twice.
    const retryable = NEVER_SENT.includes(err.cause?.code);
    throw Object.assign(new Error(err.name === 'TimeoutError' ? 'timeout' : 'network_error'), { retryable });
  }
  if (response.ok) return EmailDelivery.cleanId(body.messageId);

  // Their message can quote addresses, so only the error's code is kept.
  throw Object.assign(new Error(String(body.code || 'unknown_error').slice(0, 60)), {
    status: response.status,
    // Refused before anything was sent. Every other answer is final or leaves the outcome open.
    retryable: response.status === 429,
    retryAfterMs: Number(response.headers.get('x-sib-ratelimit-reset')) * 1000 || 0,
  });
}

async function deliver({ kind, ...message }) {
  for (let attempt = 1; ; attempt += 1) {
    let providerId;
    try {
      providerId = await post(message);
    } catch (err) {
      const delay = RETRY_DELAYS_MS[attempt - 1];
      if (!err.retryable || delay === undefined) {
        logger.error('email not accepted', { kind, error: err.message, status: err.status, attempt });
        return;
      }
      logger.warn('email will be retried', { kind, error: err.message, status: err.status, attempt });
      const wait = Math.min(Math.max(delay, err.retryAfterMs || 0), MAX_RETRY_AFTER_MS);
      await new Promise((resolve) => setTimeout(resolve, wait).unref());
      continue;
    }
    // Accepted only means that Brevo will try. Whether it arrived is reported to /webhooks/brevo.
    logger.info('email accepted', { kind, providerId, attempt });
    if (providerId) {
      await EmailDelivery.record({ providerId, status: 'accepted', kind }).catch((err) =>
        logger.warn(`Email status not stored: ${err.message}`)
      );
    }
    return;
  }
}

const isEmailEnabled = () => Boolean(process.env.BREVO_API_KEY && process.env.EMAIL_FROM);
exports.isEmailEnabled = isEmailEnabled;

function send(message) {
  // Demo accounts have addresses that cannot exist. Sending would only cost allowance and reputation.
  if (!isEmailEnabled() || message.to.endsWith('.invalid')) return;
  const work = deliver(message).finally(() => pending.delete(work));
  pending.add(work);
}

/** Give email that is being sent a moment before the process ends. */
exports.finishEmails = (ms = 5000) =>
  Promise.race([Promise.allSettled(pending), new Promise((resolve) => setTimeout(resolve, ms).unref())]);

const layout = ({ heading, name, paragraphs, rows = [], link }) => `
  <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #0f172a;">
    <div style="background: #1e3a8a; padding: 24px; color: #fff; font-size: 20px; font-weight: bold;">HireLens</div>
    <div style="padding: 24px; background: #f8fafc;">
      <h2 style="margin-top: 0;">${escapeHtml(heading)}</h2>
      <p>Hi ${escapeHtml(name)},</p>
      ${paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('')}
      ${rows.map(([label, value]) => `<p style="margin: 4px 0;"><strong>${escapeHtml(label)}:</strong> ${escapeHtml(value)}</p>`).join('')}
      ${link ? `<p><a href="${escapeHtml(link.url)}" style="display: inline-block; background: #1e3a8a; color: #fff; padding: 10px 18px; text-decoration: none; border-radius: 6px;">${escapeHtml(link.label)}</a></p>` : ''}
    </div>
  </div>`;

exports.sendApplicationConfirmation = ({ candidateName, candidateEmail, jobTitle, companyName }) =>
  send({
    kind: 'application_received',
    to: candidateEmail,
    subject: `Application received: ${jobTitle} at ${companyName}`,
    html: layout({
      heading: 'Application received',
      name: candidateName,
      paragraphs: ['Your application was submitted. The company will review it, and we will email you when its status changes.'],
      rows: [['Position', jobTitle], ['Company', companyName]],
    }),
  });

const STATUS_TEXT = {
  reviewed: 'The hiring team is reviewing your application.',
  shortlisted: 'You are on the shortlist for this position.',
  interview_scheduled: 'The company would like to interview you. The details follow once a time is set.',
  accepted: 'Congratulations, your application was accepted. The company will contact you about the next steps.',
  rejected: 'Your application was not selected this time.',
};

exports.sendStatusUpdateEmail = ({ candidateName, candidateEmail, jobTitle, companyName, newStatus }) =>
  send({
    kind: 'application_status',
    to: candidateEmail,
    subject: `Application update: ${jobTitle} at ${companyName}`,
    html: layout({
      heading: 'Application update',
      name: candidateName,
      paragraphs: [STATUS_TEXT[newStatus] || 'There is an update on your application.'],
      rows: [['Position', jobTitle], ['Company', companyName], ['Status', newStatus.replace(/_/g, ' ')]],
    }),
  });

const INTERVIEW_TEXT = {
  scheduled: ['Interview scheduled', 'An interview has been scheduled for your application.'],
  updated: ['Interview changed', 'The details of your interview have changed. These are the current ones.'],
  cancelled: ['Interview cancelled', 'Your interview has been cancelled.'],
};

/** In the interview's own timezone, which is named, so that nobody has to guess. */
const interviewTime = ({ scheduledAt, timezone }) =>
  new Intl.DateTimeFormat('en-GB', { dateStyle: 'full', timeStyle: 'short', timeZone: timezone || 'UTC' }).format(scheduledAt);

exports.sendInterviewEmail = ({ event, interview, candidateName, candidateEmail, jobTitle, companyName }) => {
  const [heading, text] = INTERVIEW_TEXT[event];
  const cancelled = event === 'cancelled';
  send({
    kind: `interview_${event}`,
    to: candidateEmail,
    subject: `${heading}: ${jobTitle} at ${companyName}`,
    html: layout({
      heading,
      name: candidateName,
      paragraphs: [text],
      rows: [
        ['Position', jobTitle],
        ['Company', companyName],
        ['Time', `${interviewTime(interview)} (${interview.timezone || 'UTC'})`],
        ...(cancelled ? [['Reason', interview.cancellationReason]] : [['Type', interview.type]]),
        ...(!cancelled && interview.locationOrLink ? [['Where', interview.locationOrLink]] : []),
      ],
    }),
  });
};

/** Says that something happened, not who: the candidate's details stay behind the sign-in. */
exports.sendRecruiterEmail = ({ event, name, email, jobTitle }) => {
  const [subject, text] = {
    application: ['New application', 'A candidate applied to your job. You can read the application in HireLens.'],
    withdrawal: ['Interview cancelled', 'A candidate withdrew their application, so the interview will not take place.'],
  }[event];
  send({
    kind: `recruiter_${event}`,
    to: email,
    subject: `${subject}: ${jobTitle}`,
    html: layout({ heading: subject, name, paragraphs: [text], rows: [['Position', jobTitle]] }),
  });
};

// The token follows "#", which browsers do not send to servers, so it stays out of access logs.
const pageLink = (page, token) => `${process.env.CLIENT_URL || 'http://localhost:3000'}/${page}#token=${token}`;

exports.sendPasswordReset = ({ name, email, token }) =>
  send({
    kind: 'password_reset',
    to: email,
    subject: 'Reset your HireLens password',
    html: layout({
      heading: 'Reset your password',
      name,
      paragraphs: ['Use this link within 30 minutes to choose a new password. If you did not ask for it, ignore this email: your password stays the same.'],
      link: { url: pageLink('reset-password', token), label: 'Choose a new password' },
    }),
  });

exports.sendEmailVerification = ({ name, email, token }) =>
  send({
    kind: 'email_verification',
    to: email,
    subject: 'Confirm your HireLens email address',
    html: layout({
      heading: 'Confirm your email address',
      name,
      paragraphs: ['Use this link within 24 hours to confirm that this address is yours.'],
      link: { url: pageLink('verify-email', token), label: 'Confirm email address' },
    }),
  });
