const rateLimit = require('express-rate-limit');

exports.apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, //15 minutes
    max: 100, //limit reach IP to 100 requests per windowMs
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        success: false,
        message: 'too many requests from this IP. please try again in 15 minutes',
    },

});

exports.authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10, //only allow 10 login/register per 15 min
    standardHeaders: true, // return rate limit info in the "RateLimit- " header
    legacyHeaders: false,
    message: {
        success: false,
        message: 'too many login/register attempts from this IP. please try again in 15 minutes',
    },
});