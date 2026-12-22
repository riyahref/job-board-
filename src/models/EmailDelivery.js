const mongoose = require('mongoose');

// A later event never moves a message back: "delivered" can arrive before "accepted" is stored.
const RANK = { accepted: 0, delayed: 1, delivered: 2, bounced: 3, failed: 3, complained: 4 };

/** What became of an email. Holds no address, subject or content. */
const emailDeliverySchema = new mongoose.Schema(
  {
    providerId: { type: String, required: true, unique: true },
    kind: { type: String },
    status: { type: String, enum: Object.keys(RANK), required: true },
    rank: { type: Number, required: true },
  },
  { timestamps: true }
);
emailDeliverySchema.index({ createdAt: 1 }, { expireAfterSeconds: 30 * 24 * 3600 });

/** Brevo writes the same id with angle brackets when it accepts an email and without them in its reports. */
emailDeliverySchema.statics.cleanId = (id) => (typeof id === 'string' ? id.replace(/^<|>$/g, '') : '');

emailDeliverySchema.statics.record = async function ({ providerId, status, kind }) {
  try {
    await this.updateOne(
      { providerId, rank: { $lt: RANK[status] } },
      { $set: { status, rank: RANK[status], ...(kind ? { kind } : {}) } },
      { upsert: true }
    );
  } catch (err) {
    if (err.code !== 11000) throw err; // Already at this state or past it.
    if (kind) await this.updateOne({ providerId }, { $set: { kind } });
  }
};

module.exports = mongoose.model('EmailDelivery', emailDeliverySchema);
