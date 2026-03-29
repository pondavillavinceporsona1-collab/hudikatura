// server/db.js
// This file creates the connection to your MySQL database.
// Every other server file imports this to talk to the database.

require('dotenv').config();
const mysql = require('mysql2');

const pool = mysql.createPool({
  host:     process.env.DB_HOST     || 'localhost',
  port:     process.env.DB_PORT     || 3306,
  user:     process.env.DB_USER     || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME     || 'hudikatura_hr',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

// Test the connection when the server starts
pool.getConnection((err, connection) => {
  if (err) {
    console.error('❌  Database connection failed:', err.message);
    console.error('    Check your .env file — DB_HOST, DB_USER, DB_PASSWORD, DB_NAME');
  } else {
    console.log('✅  Database connected successfully');
    connection.release();
  }
});

// Export as promise-based so we can use async/await
module.exports = pool.promise();
