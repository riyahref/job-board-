const Joi = require('joi');
const { webUrl } = require('../utils/rules');

const short = (max = 100) => Joi.string().trim().max(max).allow('');
const year = () => Joi.number().integer().min(1950).max(2100).allow(null);

/** `field` may not come before `other` in the same entry. */
const inOrder = (from, to, message) => (value, helpers) =>
  value[from] && value[to] && value[to] < value[from] ? helpers.message(message) : value;

const education = Joi.object({
  institution: Joi.string().trim().min(1).max(150).required(),
  degree: Joi.string().trim().min(1).max(150).required(),
  field: short(150),
  startYear: year(),
  endYear: year(),
}).custom(inOrder('startYear', 'endYear', 'Education cannot end before it starts'));

const experience = Joi.object({
  company: Joi.string().trim().min(1).max(150).required(),
  title: Joi.string().trim().min(1).max(150).required(),
  startDate: Joi.date().iso().allow(null),
  endDate: Joi.date().iso().allow(null),
  isCurrent: Joi.boolean().default(false),
  description: short(1000),
})
  .custom((value) => (value.isCurrent ? { ...value, endDate: null } : value)) // A current position has no end.
  .custom(inOrder('startDate', 'endDate', 'A position cannot end before it starts'));

exports.updateProfileSchema = Joi.object({
  name: Joi.string().trim().min(2).max(50),
  headline: short(120),
  phone: short(30),
  bio: short(500),
  skills: Joi.array().items(Joi.string().trim().min(1).max(80)).max(100),
  location: Joi.object({ city: short(), state: short(), country: short() }),
  links: Joi.object({ portfolio: webUrl().allow(''), linkedin: webUrl().allow(''), github: webUrl().allow('') }),
  education: Joi.array().max(20).items(education),
  experience: Joi.array().max(50).items(experience),
});
