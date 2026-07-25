const winston = require('winston');
const path    = require('path');

// Log format for files (JSON — machine readable)
const fileFormat = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  winston.format.errors({ stack: true }),
  winston.format.json()
);

// Log format for console (colorized — human readable)
const consoleFormat = winston.format.combine(
  winston.format.colorize(),
  winston.format.timestamp({ format: 'HH:mm:ss' }),
  winston.format.printf(({ timestamp, level, message, ...meta }) => {
    const extras = Object.keys(meta).length ? JSON.stringify(meta) : '';
    return `[${timestamp}] ${level}: ${message} ${extras}`;
  })
);

const logger = winston.createLogger({
  level: process.env.NODE_ENV === 'production' ? 'info' : 'debug',
  

  transports: [
    // Console — always on
    new winston.transports.Console({
      format: consoleFormat,
    }),

    // Error log file — only errors
    new winston.transports.File({
      filename: path.join('logs', 'error.log'),
      level:    'error',
      format:   fileFormat,
    }),

    // Combined log file — everything
    new winston.transports.File({
      filename: path.join('logs', 'combined.log'),
      format:   fileFormat,
    }),
  ],

  // Handle uncaught exceptions
  exceptionHandlers: [
    new winston.transports.File({
      filename: path.join('logs', 'exceptions.log'),
      format:   fileFormat,
    }),
  ],
});

module.exports = logger;