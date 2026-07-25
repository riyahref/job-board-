const sendSuccess = (res, data, statusCode = 200, meta = {}) => {
  const response = { success: true, data };
  if (Object.keys(meta).length) response.meta = meta;
  res.status(statusCode).json(response);
};

const sendError = (res, message, statusCode = 500) => {
  res.status(statusCode).json({ success: false, message });
};

module.exports = { sendSuccess, sendError };