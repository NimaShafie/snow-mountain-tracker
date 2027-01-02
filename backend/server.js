require('dotenv').config({
  path: process.env.NODE_ENV === 'production' ? '.env' : '.env.local'
});

const express = require('express');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const cors = require('cors');
const cookieParser = require("cookie-parser");

const logger = require('./utils/logger');
const weatherSync = require('./jobs/weatherSync');
const roadClosureSync = require('./jobs/roadClosureSync');

const mountainsRoutes = require('./routes/mountains');
const roadClosuresRoutes = require('./routes/roadClosures');
const bookingRoutes = require('./routes/booking');
const authRoutes = require('./routes/auth');

const app = express();
const PORT = process.env.PORT || 5000;

app.set('trust proxy', 1); // required when behind proxy or Cloudflare Tunnel
app.use(helmet());
app.use(cors({
  origin: process.env.FRONTEND_BASE_URL,
  credentials: true
}));
// Cap request bodies so a single client can't exhaust memory with a huge
// payload — every endpoint here takes small JSON objects.
app.use(express.json({ limit: '10kb' }));
app.use(cookieParser());

// A generous catch-all limiter so the public, unauthenticated endpoints
// (/mountains, /road-closures) can't be hammered or scraped for free.
const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 600,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many requests, please try again later.' }
});

// A tighter limiter for the auth surface as a whole; the login/register routes
// add their own per-IP+email throttles on top of this (see routes/auth/*).
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 50,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many requests, please try again later.' }
});

app.use('/api', globalLimiter);

// Mount routes
app.use('/api/mountains', mountainsRoutes);
app.use('/api/road-closures', roadClosuresRoutes);
app.use('/api/booking', bookingRoutes);
app.use('/api/auth', authLimiter, authRoutes);

app.get('/', (req, res) => {
  res.send('Snow Mountain Tracker Backend is running!');
});

// Surface async failures that would otherwise crash the process silently.
process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled promise rejection:', reason);
});

app.listen(PORT, () => {
  logger.info(`Server is running on port ${PORT}`);
  weatherSync.start();      // 3-hour weather sync
  roadClosureSync.start();  // 15-minute Caltrans road-closure sync
});
