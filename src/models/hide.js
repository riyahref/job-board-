/** toJSON transform that keeps fields out of every response, whatever a query selected. */
module.exports = (fields) => (doc, ret) => {
  fields.forEach((field) => delete ret[field]);
  return ret;
};
