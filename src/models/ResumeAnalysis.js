const mongoose = require('mongoose');
const { PARSER_VERSION } = require('../config/aiVersions');

const resumeAnalysisSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    resumeId: { type: mongoose.Schema.Types.ObjectId, required: true },
    processingStatus: {
      type: String,
      enum: ['PENDING', 'QUEUED', 'PROCESSING', 'COMPLETED', 'FAILED', 'RETRYING', 'CANCELLED'],
      default: 'PENDING',
    },
    // "application": resumeId is an application id and the file is the one submitted with it.
    source: { type: String, enum: ['saved', 'application'], default: 'saved' },
    parserVersion: { type: String, default: PARSER_VERSION },
    taxonomyVersion: { type: String, default: null },
    // Copied out of extractedData so search can use an index.
    skillIds: { type: [String], default: [] },
    demonstratedSkillIds: { type: [String], default: [] },
    projectSkillIds: { type: [String], default: [] },
    extractedData: { type: mongoose.Schema.Types.Mixed, default: null },
    extractionMetadata: { type: mongoose.Schema.Types.Mixed, default: {} },
    processingError: { type: String, default: null },
  },
  { timestamps: true }
);

resumeAnalysisSchema.index({ userId: 1, resumeId: 1, parserVersion: 1 }, { unique: true });
resumeAnalysisSchema.index({ resumeId: 1 });
resumeAnalysisSchema.index({ skillIds: 1 });

module.exports = mongoose.model('ResumeAnalysis', resumeAnalysisSchema);
