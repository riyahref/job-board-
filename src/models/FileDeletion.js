const mongoose = require('mongoose');
const logger = require('../utils/logger');

/** Stored files that still have to be deleted, because the storage service did not confirm it. */
const fileDeletionSchema = new mongoose.Schema(
  { publicId: { type: String, required: true, unique: true }, attempts: { type: Number, default: 0 } },
  { timestamps: true }
);
fileDeletionSchema.index({ updatedAt: 1 });

/** Never throws: it runs after the action it belongs to has been done. */
fileDeletionSchema.statics.add = async function (publicId) {
  try {
    await this.updateOne({ publicId }, { $inc: { attempts: 1 } }, { upsert: true });
  } catch (err) {
    logger.error(`Stored file must be deleted by hand: ${publicId} (${err.message})`);
  }
};

module.exports = mongoose.model('FileDeletion', fileDeletionSchema);
