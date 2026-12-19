const check = (schema, source) => (req, res, next) => {
  const { error, value } = schema.validate(req[source] ?? {}, { abortEarly: false, stripUnknown: true });

  if (error) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: error.details.map((detail) => ({ field: detail.path.join('.'), message: detail.message })),
    });
  }

  // Express 5 parses `req.query` again on every read, so it has to be replaced, not assigned.
  Object.defineProperty(req, source, { value, writable: true, configurable: true, enumerable: true });
  next();
};

module.exports = (schema) => check(schema, 'body');
module.exports.query = (schema) => check(schema, 'query');
