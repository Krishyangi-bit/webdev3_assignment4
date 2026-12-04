// Central configuration: loads .env once, validates it and exposes typed values.
// Every other module reads settings from here instead of touching process.env.
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env'), quiet: true });

const REQUIRED = ['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET'];

const missing = REQUIRED.filter((key) => !process.env[key]);
if (missing.length) {
  console.error(`[config] Missing required environment variables: ${missing.join(', ')}`);
  console.error('[config] Copy .env.example to .env and fill in the values.');
  process.exit(1);
}

if (process.env.JWT_ACCESS_SECRET === process.env.JWT_REFRESH_SECRET) {
  console.error('[config] JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be different.');
  process.exit(1);
}

const env = process.env.NODE_ENV || 'development';

module.exports = Object.freeze({
  env,
  isProduction: env === 'production',
  port: Number(process.env.PORT) || 5000,
  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET,
    refreshSecret: process.env.JWT_REFRESH_SECRET,
    accessTtl: process.env.ACCESS_TOKEN_TTL || '15m',
    refreshTtl: process.env.REFRESH_TOKEN_TTL || '7d',
  },
  bcryptRounds: Number(process.env.BCRYPT_SALT_ROUNDS) || 10,
  dbFile: path.resolve(__dirname, '..', '..', process.env.DB_FILE || 'data/db.json'),
});
