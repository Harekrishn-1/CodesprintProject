const express = require('express');
const app = express();
require('dotenv').config();
const main = require('./config/db');
const cookieParser = require('cookie-parser');
const cors = require('cors');

const authRouter = require('./routes/userAuth');
const redisClient = require('./config/redis');
const problemRouter = require('./routes/problemCreator');
const submitRouter = require('./routes/submit');
const aiRouter = require('./routes/aiChatting');
const videoRouter = require('./routes/videoCreator');
const contestRouter = require('./routes/contestCreator');
const sheetRouter = require('./routes/sheetRouter');

// Render ke proxy ke peeche chalta hai — secure cookies ke liye zaroori
app.set('trust proxy', 1);

const allowedOrigins = [
  'http://localhost:5173',
  process.env.FRONTEND_URL,
].filter(Boolean);

app.use(cors({
  origin: function (origin, callback) {
    if (!origin) return callback(null, true);      // Postman/curl
    if (allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error('Not allowed by CORS: ' + origin));
  },
  credentials: true,
}));

app.use(express.json());
app.use(cookieParser());

app.use('/user', authRouter);
app.use('/problem', problemRouter);
app.use('/submission', submitRouter);
app.use('/ai', aiRouter);
app.use('/video', videoRouter);
app.use('/contest', contestRouter);
app.use('/sheet', sheetRouter);

const dns = require('dns');
dns.setServers(['8.8.8.8', '1.1.1.1']);

const PORT = process.env.PORT || 3000;

const InitializeConnection = async () => {
  try {
    // MongoDB zaroori hai — na juda to chalne ka koi matlab nahi
    await main();
    console.log('DB Connected');

    // Redis optional hai — na juda to bhi server chalega
    try {
      await redisClient.connect();
      console.log('Redis Connected');
    } catch (err) {
      console.error('Redis unavailable, continuing without it:', err.message);
    }

    app.listen(PORT, () => {
      console.log('Server listening at port number: ' + PORT);
    });

  } catch (err) {
    console.error('Startup failed:', err.message);
    process.exit(1);
  }
};

InitializeConnection();