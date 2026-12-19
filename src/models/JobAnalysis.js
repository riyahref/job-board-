const mongoose = require('mongoose');
const { PARSER_VERSION } = require('../config/aiVersions');

const jobAnalysisSchema = new mongoose.Schema(
  {
    jobId: { type: mongoose.Schema.Types.ObjectId, ref: 'Job', required: true },
    jobContentHash: { type: String, required: true },
    parsedRequirements: { type: mongoose.Schema.Types.Mixed, default: null },
    parserVersion: { type: String, default: PARSER_VERSION },
    taxonomyVersion: { type: String, default: null },
    skillIds: { type: [String], default: [] },
    requiredSkillIds: { type: [String], default: [] },
    analysisStatus: {
      type: String,
      enum: ['PENDING', 'QUEUED', 'PROCESSING', 'COMPLETED', 'FAILED', 'RETRYING', 'CANCELLED'],
      default: 'PENDING',
    },
    processingError: { type: String, default: null },
  },
  { timestamps: true }
);

jobAnalysisSchema.index({ jobId: 1, jobContentHash: 1, parserVersion: 1 }, { unique: true });
jobAnalysisSchema.index({ skillIds: 1 });

module.exports = mongoose.model('JobAnalysis', jobAnalysisSchema);
