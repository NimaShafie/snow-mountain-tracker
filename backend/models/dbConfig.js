const fs = require('fs');
require('dotenv').config();

// MySQL's RSA public key (PEM). mysql2 needs it to log in with
// caching_sha2_password over a connection without TLS.
const keyFile = process.env.MYSQL_SERVER_PUBLIC_KEY_FILE;

module.exports = {
  host: process.env.MYSQL_HOST,
  user: process.env.MYSQL_USER,
  password: process.env.MYSQL_PASSWORD,
  database: process.env.MYSQL_DATABASE,
  port: process.env.MYSQL_PORT,
  ...(keyFile && { serverPublicKey: fs.readFileSync(keyFile, 'utf8') }),
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
};
