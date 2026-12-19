const express = require('express');
const router = express.Router();
const searchController = require('../controllers/searchController');
const { protect } = require('../middleware/auth');
const authorize = require('../middleware/authorize');
const validate = require('../middleware/validate');
const { talentSearchLimiter } = require('../middleware/rateLimiter');
const { talentSearchSchema } = require('../validators/talentValidator');

router.post(
  '/search',
  protect,
  authorize('company'),
  talentSearchLimiter,
  validate(talentSearchSchema),
  searchController.searchTalent
);

module.exports = router;
