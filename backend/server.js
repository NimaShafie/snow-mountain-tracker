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

const locationRoutes = require('./routes/location');
const mountainsRoutes = require('./routes/mountains');
const roadClosuresRoutes = require('./routes/roadClosures');
const reservationsRoutes = require('./routes/reservations');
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
app.use(express.json());
app.use(cookieParser());

// Throttle auth endpoints to slow brute-force / credential-stuffing attempts.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many requests, please try again later.' }
});

// Mount routes
app.use('/api/location', locationRoutes);
app.use('/api/mountains', mountainsRoutes);
app.use('/api/road-closures', roadClosuresRoutes);
app.use('/api/reservations', reservationsRoutes);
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
  weatherSync.start(); // kick off weather + road-closure sync jobs
});
