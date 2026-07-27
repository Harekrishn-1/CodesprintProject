const { createClient } = require('redis');

const redisClient = createClient({
  url: process.env.REDIS_URL,
  socket: {
    reconnectStrategy: (retries) => {
      if (retries > 10) return new Error('Redis: giving up after 10 retries');
      return Math.min(retries * 200, 3000);   // 200ms, 400ms... max 3s
    },
  },
});

// YE LINE SABSE ZAROORI HAI — bina iske process crash karta hai
redisClient.on('error', (err) => {
  console.error('Redis error:', err.message);
});

redisClient.on('connect', () => console.log('Redis connected'));
redisClient.on('reconnecting', () => console.log('Redis reconnecting...'));

module.exports = redisClient;