const nodemailer = require('nodemailer');

// create transporter
const createTransporter = () => {
    return nodemailer.createTransport({
        host: process.env.EMAIL_HOST,
        port:   process.env.EMAIL_PORT,
        secure: false,   // true for port 465, false for 587
        auth: {
           user: process.env.EMAIL_USER,
           pass: process.env.EMAIL_PASS,
        },
    });
};

//base send function 
const sendEmail = async ({ to, subject, html}) => {
    const transporter = createTransporter();

    const mailOptions = {
        from: process.env.EMAIL_FROM,
        to,
        subject,
        html,
    };

    await transporter.sendMail(mailOptions);
};

// ─── Email Templates ───────────────────────────────────────

// Template 1: Application received
exports.sendApplicationConfirmation = async ({ candidateName, candidateEmail, jobTitle, companyName }) => {
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <div style="background-color: #1E3A5F; padding: 30px; text-align: center;">
        <h1 style="color: white; margin: 0;">Job Board</h1>
      </div>

      <div style="padding: 30px; background-color: #f9f9f9;">
        <h2 style="color: #1E3A5F;">Application Received! 🎉</h2>
        <p>Hi <strong>${candidateName}</strong>,</p>
        <p>Your application has been successfully submitted.</p>

        <div style="background: white; border-left: 4px solid #2E86AB; padding: 15px; margin: 20px 0;">
          <p style="margin: 0;"><strong>Position:</strong> ${jobTitle}</p>
          <p style="margin: 8px 0 0;"><strong>Company:</strong> ${companyName}</p>
          <p style="margin: 8px 0 0;"><strong>Status:</strong> Pending Review</p>
        </div>

        <p>The company will review your application and update you on the status.</p>
        <p>Good luck! 🤞</p>
      </div>

      <div style="background-color: #1E3A5F; padding: 15px; text-align: center;">
        <p style="color: #aaa; margin: 0; font-size: 12px;">
          Job Board API — You received this email because you applied for a job.
        </p>
      </div>
    </div>
  `;

  await sendEmail({
    to:      candidateEmail,
    subject: `Application Received — ${jobTitle} at ${companyName}`,
    html,
  });
};

// Template 2: Status update
exports.sendStatusUpdateEmail = async ({ candidateName, candidateEmail, jobTitle, companyName, newStatus }) => {
  const statusConfig = {
    reviewed: {
      emoji:   '👀',
      color:   '#E67E22',
      message: 'Your application is being reviewed by the hiring team.',
      action:  'Keep an eye on your inbox for further updates.',
    },
    accepted: {
      emoji:   '🎉',
      color:   '#27AE60',
      message: 'Congratulations! Your application has been accepted.',
      action:  'The company will reach out to you shortly with next steps.',
    },
    rejected: {
      emoji:   '😔',
      color:   '#C0392B',
      message: 'Unfortunately, your application was not selected this time.',
      action:  'Don\'t be discouraged — keep applying to other positions!',
    },
  };

  const config = statusConfig[newStatus] || statusConfig.reviewed;

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <div style="background-color: #1E3A5F; padding: 30px; text-align: center;">
        <h1 style="color: white; margin: 0;">Job Board</h1>
      </div>

      <div style="padding: 30px; background-color: #f9f9f9;">
        <h2 style="color: #1E3A5F;">
          Application Update ${config.emoji}
        </h2>
        <p>Hi <strong>${candidateName}</strong>,</p>
        <p>There's an update on your application.</p>

        <div style="background: white; border-left: 4px solid ${config.color}; padding: 15px; margin: 20px 0;">
          <p style="margin: 0;"><strong>Position:</strong> ${jobTitle}</p>
          <p style="margin: 8px 0 0;"><strong>Company:</strong> ${companyName}</p>
          <p style="margin: 8px 0 0;">
            <strong>New Status:</strong>
            <span style="color: ${config.color}; font-weight: bold; text-transform: capitalize;">
              ${newStatus}
            </span>
          </p>
        </div>

        <p>${config.message}</p>
        <p>${config.action}</p>
      </div>

      <div style="background-color: #1E3A5F; padding: 15px; text-align: center;">
        <p style="color: #aaa; margin: 0; font-size: 12px;">
          Job Board API — Application status notification.
        </p>
      </div>
    </div>
  `;

  await sendEmail({
    to:      candidateEmail,
    subject: `Application ${newStatus.charAt(0).toUpperCase() + newStatus.slice(1)} — ${jobTitle} at ${companyName}`,
    html,
  });
};