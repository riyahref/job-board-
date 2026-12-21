/** Emailed single-use links, and removal of candidate accounts. */
const crypto = require('crypto');
const Application = require('../models/Application');
const Interview = require('../models/Interview');
const JobMatch = require('../models/JobMatch');
const Notification = require('../models/Notification');
const ResumeAnalysis = require('../models/ResumeAnalysis');
const User = require('../models/User');
const { recordAudit } = require('../utils/audit');
const { withdraw } = require('./applications');
const { releaseResumeFile } = require('./aiAnalysis');

const hash = (token) => crypto.createHash('sha256').update(token).digest('hex');

/** Store the hash of a new token on `<kind>Token` and return the token itself for the email. */
async function createToken(user, kind, minutes) {
  const token = crypto.randomBytes(32).toString('hex');
  await User.updateOne(
    { _id: user._id },
    { [`${kind}Token`]: hash(token), [`${kind}Expires`]: new Date(Date.now() + minutes * 60000) }
  );
  return token;
}

/** Find the active user a token belongs to and use it up. Two requests cannot both succeed. */
const redeemToken = (kind, token, update = {}) =>
  User.findOneAndUpdate(
    { [`${kind}Token`]: hash(token), [`${kind}Expires`]: { $gt: new Date() }, isActive: true },
    { $set: update, $unset: { [`${kind}Token`]: 1, [`${kind}Expires`]: 1 } },
    { returnDocument: 'after' }
  );

/** Remove a candidate and everything about them, including files. */
async function deleteCandidate(userId) {
  // Hidden first, so that searches stop finding them. Still active, so a failure below can be retried.
  const user = await User.findByIdAndUpdate(userId, {
    talentDiscovery: { isDiscoverable: false, consentedAt: null },
  }).select('+resumes.publicId');

  const withdrawAll = async () => {
    for (const application of await Application.find({ candidate: userId }).select('+resumePublicId')) {
      await withdraw(application);
    }
  };
  await withdrawAll();
  const files = user.resumes.map((r) => r.publicId);
  // Before the files: a file is only deleted when nothing refers to it.
  await User.deleteOne({ _id: userId });
  await withdrawAll(); // Again, for an application sent in between.
  for (const file of files) await releaseResumeFile(file);

  await Promise.all([
    ResumeAnalysis.deleteMany({ userId }),
    JobMatch.deleteMany({ candidateId: userId }),
    Interview.deleteMany({ candidate: userId }),
    Notification.deleteMany({ user: userId }),
  ]);
  // Ids only: shows that the deletion happened.
  await recordAudit({ actor: userId, action: 'account_deleted', targetType: 'user', targetId: userId });
}

module.exports = { createToken, redeemToken, deleteCandidate };
