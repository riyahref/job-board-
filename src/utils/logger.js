const path = require('path');
const winston = require('winston');
const { currentRequestId } = require('./requestContext');

const { combine, timestamp, errors, json, colorize, printf } = winston.format;
const production = process.env.NODE_ENV === 'production';

const withRequestId = winston.format((info) => {
  const requestId = currentRequestId();
  return requestId ? { ...info, requestId } : info;
});
const machine = combine(withRequestId(), timestamp(), errors({ stack: true }), json());
const human = combine(
  withRequestId(),
  colorize(),
  timestamp({ format: 'HH:mm:ss' }),
  printf(({ timestamp: time, level, message, ...meta }) =>
    `[${time}] ${level}: ${message} ${Object.keys(meta).length ? JSON.stringify(meta) : ''}`)
);
const file = (name, options) =>
  new winston.transports.File({
    filename: path.join('logs', name), format: machine, maxsize: 10 * 1024 * 1024, maxFiles: 5, tailable: true, ...options,
  });

module.exports = winston.createLogger({
  level: process.env.LOG_LEVEL || (production ? 'info' : 'debug'),
  transports: [
    new winston.transports.Console({ format: production ? machine : human }),
    file('error.log', { level: 'error' }),
    file('combined.log'),
  ],
  exceptionHandlers: [new winston.transports.Console({ format: machine }), file('exceptions.log')],
});
