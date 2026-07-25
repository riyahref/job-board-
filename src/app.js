const express = require('express');
const helmet  = require('helmet');
const cors    = require('cors');
const morgan  = require('morgan');
const logger = require('./utils/logger');

const app = express();

// ─── Security Headers ──────────────────────────────────────
app.use(helmet());

// ─── CORS ─────────────────────────────────────────────────
app.use(cors({
  origin: process.env.CLIENT_URL || '*',
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

// ─── Body Parsing (MUST come before sanitizer) ────────────
app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: true, limit: '10kb' }));

// ─── NoSQL Injection Protection (AFTER body parser) ───────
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
  sanitize(req.params);
  sanitize(req.query);
  next();
});

// ─── Request Logging (development only) ───────────────────


// Morgan logs HTTP requests through Winston
app.use(morgan('combined', {
  stream: {
    write: (message) => logger.info(message.trim()),
  },
  skip: (req) => req.url === '/health',  // skip health checks
}));
// ─── Health Check ──────────────────────────────────────────
app.get('/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Job Board API is running',
    environment: process.env.NODE_ENV,
    timestamp: new Date().toISOString(),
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