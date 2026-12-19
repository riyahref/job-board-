/**
 * Create an administrator. Registration cannot do this on purpose.
 *
 *   ADMIN_PASSWORD='...' node scripts/create-admin.js admin@example.com "Admin Name"
 *
 * The password comes from the environment, so it does not end up in the process list.
 */
const mongoose = require('mongoose');
const User = require('../src/models/User');
const { registerSchema } = require('../src/validators/authValidators');

async function createAdmin({ email, name, password }) {
  const { error, value } = registerSchema.validate({ email, name, password });
  if (error) throw new Error(error.message);
  // Never changes an existing account: that would turn a typing mistake into a takeover.
  if (await User.exists({ email: value.email })) throw new Error('An account with this email already exists.');
  return User.create({ ...value, role: 'admin', isEmailVerified: true });
}

module.exports = { createAdmin };

if (require.main === module) {
  require('dotenv').config({ quiet: true });
  (async () => {
    await mongoose.connect(process.env.MONGO_URI);
    const [email, name = 'Administrator'] = process.argv.slice(2);
    const user = await createAdmin({ email, name, password: process.env.ADMIN_PASSWORD });
    process.stdout.write(`Administrator created: ${user._id}\n`);
  })()
    .catch((err) => {
      process.stderr.write(`Not created: ${err.message}\n`);
      process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
}
