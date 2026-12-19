const mongoose = require('mongoose');
const { SCORE_VERSION } = require('../config/aiVersions');

const jobMatchSchema = new mongoose.Schema(
  {
    candidateId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    resumeId: { type: mongoose.Schema.Types.ObjectId, required: true },
    jobId: { type: mongoose.Schema.Types.ObjectId, ref: 'Job', required: true },
    applicationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Application', default: null },
    overallScore: { type: Number, required: true, min: 0, max: 100 },
    evaluationStatus: { type: String, enum: ['scored', 'insufficient_data'], default: 'scored' },
    scoreVersion: { type: String, default: SCORE_VERSION },
    taxonomyVersion: { type: String, default: null },
    jobContentHash: { type: String, default: null },
    requirements: { type: mongoose.Schema.Types.Mixed, default: [] },
    confidence: { type: mongoose.Schema.Types.Mixed, default: null },
    notice: { type: String, default: null },
    dimensions: { type: mongoose.Schema.Types.Mixed, required: true },
    strengths: { type: [String], default: [] },
    skillGaps: { type: [String], default: [] },
    recommendations: { type: [String], default: [] },
    limitations: { type: [String], default: [] },
    explanation: { type: String, required: true },
    modelMetadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

jobMatchSchema.index({ candidateId: 1, resumeId: 1, jobId: 1, scoreVersion: 1 }, { unique: true });
jobMatchSchema.index({ applicationId: 1 });

module.exports = mongoose.model('JobMatch', jobMatchSchema);
