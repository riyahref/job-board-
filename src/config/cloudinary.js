const cloudinary = require('cloudinary').v2;

cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key:    process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
});

/** Without all three, every call to Cloudinary fails at once, so resume storage is off rather than broken. */
const isStorageConfigured = (env = process.env) =>
    Boolean(env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET);

module.exports = cloudinary;
module.exports.isStorageConfigured = isStorageConfigured;
