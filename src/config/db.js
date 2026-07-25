const mongoose = require('mongoose');

const connectDB = async () => {
    try {
        const conn = await mongoose.connect(process.env.MONGO_URI);

        console.log(`Monghodb connected: ${conn.connection.host}`);

        //handle connection events after initial connecttion
        mongoose.connection.on('disconnected', () => {
            console.warn('MongoDB disconnected');
        });

        mongoose.connection.on('reconnected', () => {
            console.log("MongoDB reconnected");
        });
        } catch (error) {
            console.error(`error connecting to mongodb: ${error.message}`);
            console.error('Full error:', error);
            process.exit(1);
        }
};

module.exports = connectDB;
