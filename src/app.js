const express = require('express');
const helmet  = require('helmet');
const cors    = require('cors');
const logger = require('./utils/logger');
const { requestContext } = require('./utils/requestContext');

const app = express();
// How many of our own proxies a request passes. Too many lets callers invent their address; too few blocks everyone together.
app.set('trust proxy', Number(process.env.TRUST_PROXY_HOPS) || 1);

app.use(requestContext);

// One line per request. The query is left out because it can hold what someone searched for.
app.use((req, res, next) => {
  const started = process.hrtime.bigint();
  res.on('finish', () => {
    if (req.path === '/health') return;
    logger.info('request', {
      method: req.method,
      path: req.originalUrl.split('?')[0],
      status: res.statusCode,
      ms: Math.round(Number(process.hrtime.bigint() - started) / 1e6),
      userId: req.user?.userId,
    });
  });
  next();
});

// ─── Security Headers ──────────────────────────────────────
app.use(helmet());

// ─── CORS ─────────────────────────────────────────────────
app.use(cors({
  origin: process.env.CLIENT_URL || '*',
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
  exposedHeaders: ['X-Request-Id', 'RateLimit-Remaining', 'RateLimit-Reset'],
}));

// ─── Webhooks (need the unparsed body, and are signed rather than rate limited) ───
const webhookRoutes = require('./routes/webhookRoutes');
app.use('/api/v1/webhooks', webhookRoutes);

// ─── Body Parsing (MUST come before sanitizer) ────────────
// A complete profile or job description in a non-Latin script is well over 10 KB.
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: true, limit: '10kb' }));

// ─── NoSQL Injection Protection (AFTER body parser) ───────
// Query strings cannot hold objects here (Express 5 does not parse "a[$ne]=1"), and lists validate them.
app.use((req, res, next) => {
  const sanitize = (obj) => {
    if (obj && typeof obj === 'object') {
      Object.keys(obj).forEach((key) => {
        if (key.startsWith('$') || key.includes('.')) {
          delete obj[key];
        } else {
          sanitize(obj[key]);
        }
      });
    }
  };
  sanitize(req.body);
  next();
});

const mongoose = require('mongoose');
const redis = require('./config/redis');
const { checkAIService } = require('./services/aiClient');

// ─── Health & Readiness Checks ─────────────────────────────
const healthPayload = () => ({
  success: true,
  message: 'Job Board API is running',
  environment: process.env.NODE_ENV,
  timestamp: new Date().toISOString(),
});

app.get('/health', (req, res) => {
  res.status(200).json(healthPayload());
});

app.get('/api/health', (req, res) => {
  res.status(200).json(healthPayload());
});

// MongoDB and Redis decide readiness. The AI service is reported but does not: without it only the AI
// features answer 503, and a free AI service that sleeps would otherwise make the whole API look down.
app.get('/api/readyz', async (req, res) => {
  const mongoReady = mongoose.connection.readyState === 1;
  const redisReady = Boolean(redis && redis.status === 'ready');
  const ready = mongoReady && redisReady;
  const aiService = await checkAIService();
  res.status(ready ? 200 : 503).json({
    success: ready,
    dependencies: {
      mongodb: mongoReady ? 'ready' : 'not_ready',
      redis: redisReady ? 'ready' : 'not_ready',
      ai_service: aiService,
    },
  });
});

// ─── Rate Limiting ─────────────────────────────────────────
const { apiLimiter } = require('./middleware/rateLimiter');
app.use('/api', apiLimiter);

// ─── Routes ───────────────────────────────────────────────
const authRoutes = require('./routes/authRoutes');
app.use('/api/v1/auth', authRoutes);

const companyRoutes = require('./routes/companyRoutes');
app.use('/api/v1/companies', companyRoutes);

const jobRoutes = require('./routes/jobRoutes');
app.use('/api/v1/jobs', jobRoutes);

const applicationRoutes = require('./routes/applicationRoutes');
app.use('/api/v1/applications', applicationRoutes);

const candidateRoutes = require('./routes/candidateRoutes');
app.use('/api/v1/candidates', candidateRoutes);

const interviewRoutes = require('./routes/interviewRoutes');
app.use('/api/v1/interviews', interviewRoutes);

const notificationRoutes = require('./routes/notificationRoutes');
app.use('/api/v1/notifications', notificationRoutes);

const adminRoutes = require('./routes/adminRoutes');
app.use('/api/v1/admin', adminRoutes);

const aiRoutes = require('./routes/aiRoutes');
app.use('/api/v1/ai', aiRoutes);

const talentRoutes = require('./routes/talentRoutes');
app.use('/api/v1/talent', talentRoutes);

// ─── 404 Handler ──────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route ${req.originalUrl} not found`,
  });
});

// ─── Global Error Handler (MUST be last) ──────────────────
const errorHandler = require('./middleware/errorHandler');
app.use(errorHandler);

module.exports = app;
