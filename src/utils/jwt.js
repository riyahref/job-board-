const crypto = require('crypto');
const jwt = require('jsonwebtoken');

exports.signToken = (userId, role, { isDemo = false } = {}) => {
  return jwt.sign(
    { userId, role, jti: crypto.randomUUID(), ...(isDemo ? { isDemo } : {}) }, // payload with unique JTI
    process.env.JWT_SECRET,                     // secret
    { expiresIn: process.env.JWT_EXPIRES_IN }   // options
  );
};

exports.verifyToken = (token) => {
  return jwt.verify(token, process.env.JWT_SECRET);
};