const jwt = require('jsonwebtoken');
exports.signToken = (userId, role) => {
  return jwt.sign(
    { userId, role },                    // payload
    process.env.JWT_SECRET,              // secret
    { expiresIn: process.env.JWT_EXPIRES_IN }  // options
  );
};

exports.verifyToken = (token) => {
  return jwt.verify(token, process.env.JWT_SECRET);
};