// server/routes/auth.js
// Handles login and logout logic

const express = require('express');
const bcrypt  = require('bcryptjs');
const db      = require('../db');
const router  = express.Router();

// ── GET /login ─────────────────────────────────────────────────────────────
// Shows the login page
router.get('/login', (req, res) => {
  // If already logged in, redirect to dashboard
  if (req.session && req.session.user) {
    return res.redirect('/dashboard');
  }
  res.sendFile('login.html', { root: './public' });
});

// ── POST /login ────────────────────────────────────────────────────────────
// Processes the login form submission
router.post('/login', async (req, res) => {
  const { email, password } = req.body;

  // Basic validation
  if (!email || !password) {
    return res.json({ success: false, message: 'Email and password are required.' });
  }

  try {
    // Find the user by email
    const [rows] = await db.query(
      `SELECT u.*, e.first_name, e.last_name, e.profile_photo
       FROM users u
       LEFT JOIN employees e ON u.employee_id = e.employee_id
       WHERE u.email = ? AND u.status = 'Active'
       LIMIT 1`,
      [email]
    );

    if (rows.length === 0) {
      // Don't say "email not found" — just say invalid credentials (security)
      return res.json({ success: false, message: 'Invalid email or password.' });
    }

    const user = rows[0];

    // Check if password matches the stored hash
    const passwordMatch = await bcrypt.compare(password, user.password_hash);
    if (!passwordMatch) {
      return res.json({ success: false, message: 'Invalid email or password.' });
    }

    // Update last_login timestamp
    await db.query('UPDATE users SET last_login = NOW() WHERE user_id = ?', [user.user_id]);

    // Save user info in the session (this is what keeps them logged in)
    req.session.user = {
      user_id:     user.user_id,
      employee_id: user.employee_id,
      email:       user.email,
      role:        user.role,
      first_name:  user.first_name  || 'System',
      last_name:   user.last_name   || 'Admin',
      full_name:   `${user.first_name || 'System'} ${user.last_name || 'Admin'}`,
      photo:       user.profile_photo || null
    };

    return res.json({ success: true, redirect: '/dashboard' });

  } catch (err) {
    console.error('Login error:', err);
    return res.json({ success: false, message: 'Server error. Please try again.' });
  }
});

// ── GET /logout ────────────────────────────────────────────────────────────
// Logs the user out and clears their session
router.get('/logout', (req, res) => {
  req.session.destroy(() => {
    res.redirect('/login?message=You+have+been+logged+out');
  });
});

module.exports = router;
