const nodemailer = require('nodemailer');
const logger = require('./logger');

const escapeHtml = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const RETRY_DELAYS_MS = [2000, 15000];
const pending = new Set();

const createTransporter = () => {
  const port = Number(process.env.EMAIL_PORT) || 587;
  return nodemailer.createTransport({
    host: process.env.EMAIL_HOST,
    port,
    secure: port === 465, // Other ports upgrade with STARTTLS.
    ...(process.env.EMAIL_USER ? { auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS } } : {}),
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 20000,
  });
};

async function deliver({ to, subject, html }) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      await createTransporter().sendMail({ from: process.env.EMAIL_FROM || process.env.EMAIL_USER, to, subject, html });
      return;
    } catch (err) {
      // 5xx answers are final. The address and content stay out of the log.
      if (err.responseCode >= 500 || attempt >= RETRY_DELAYS_MS.length) {
        logger.error(`Email not sent: ${err.code || err.responseCode || 'unknown error'}`, { subject });
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAYS_MS[attempt]).unref());
    }
  }
}

exports.isEmailEnabled = () => Boolean(process.env.EMAIL_HOST);

/** Never delays or fails the action it belongs to. */
function send(message) {
  if (!process.env.EMAIL_HOST) return;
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
  interview_scheduled: 'An interview has been scheduled. The details are on your Interviews page.',
  accepted: 'Congratulations, your application was accepted. The company will contact you about the next steps.',
  rejected: 'Your application was not selected this time.',
};

exports.sendStatusUpdateEmail = ({ candidateName, candidateEmail, jobTitle, companyName, newStatus }) =>
  send({
    to: candidateEmail,
    subject: `Application update: ${jobTitle} at ${companyName}`,
    html: layout({
      heading: 'Application update',
      name: candidateName,
      paragraphs: [STATUS_TEXT[newStatus] || 'There is an update on your application.'],
      rows: [['Position', jobTitle], ['Company', companyName], ['Status', newStatus.replace(/_/g, ' ')]],
    }),
  });

// The token follows "#", which browsers do not send to servers, so it stays out of access logs.
const pageLink = (page, token) => `${process.env.CLIENT_URL || 'http://localhost:3000'}/${page}#token=${token}`;

exports.sendPasswordReset = ({ name, email, token }) =>
  send({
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
    to: email,
    subject: 'Confirm your HireLens email address',
    html: layout({
      heading: 'Confirm your email address',
      name,
      paragraphs: ['Use this link within 24 hours to confirm that this address is yours.'],
      link: { url: pageLink('verify-email', token), label: 'Confirm email address' },
    }),
  });
