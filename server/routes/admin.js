// server/routes/admin.js
const express = require('express');
const bcrypt  = require('bcryptjs');
const db      = require('../db');
const { requireLogin, requireRole } = require('../middleware/auth');
const router  = express.Router();

// ── Page routes ────────────────────────────────────────────────────────────
router.get('/users',    requireLogin, requireRole('Admin'), (req, res) => {
  res.sendFile('users.html', { root: './public' });
});
router.get('/settings', requireLogin, requireRole('Admin'), (req, res) => {
  res.sendFile('settings.html', { root: './public' });
});

// ── API: List users ────────────────────────────────────────────────────────
router.get('/api/users', requireLogin, requireRole('Admin'), async (req, res) => {
  try {
    const [users] = await db.query(
      `SELECT u.user_id, u.email, u.role, u.status, u.last_login, u.created_at,
              CONCAT(e.first_name,' ',e.last_name) AS full_name,
              e.employee_id, e.position
       FROM users u
       LEFT JOIN employees e ON u.employee_id = e.employee_id
       ORDER BY u.created_at DESC`
    );
    res.json({ success: true, users });
  } catch (err) {
    res.json({ success: false, message: err.message });
  }
});

// ── API: Create user account ───────────────────────────────────────────────
router.post('/api/users', requireLogin, requireRole('Admin'), async (req, res) => {
  try {
    const { employee_id, email, password, role } = req.body;
    const hash = await bcrypt.hash(password, 10);
    await db.query(
      `INSERT INTO users (employee_id, email, password_hash, role, status)
       VALUES (?,?,?,?,'Active')`,
      [employee_id||null, email, hash, role]
    );
    res.json({ success: true, message: 'User account created.' });
  } catch (err) {
    res.json({ success: false, message: err.message });
  }
});

// ── API: Toggle user status ────────────────────────────────────────────────
router.patch('/api/users/:id/toggle', requireLogin, requireRole('Admin'), async (req, res) => {
  try {
    const [[user]] = await db.query('SELECT status FROM users WHERE user_id=?', [req.params.id]);
    if (!user) return res.json({ success: false, message: 'User not found.' });
    const newStatus = user.status === 'Active' ? 'Inactive' : 'Active';
    await db.query('UPDATE users SET status=? WHERE user_id=?', [newStatus, req.params.id]);
    res.json({ success: true, status: newStatus, message: `User ${newStatus.toLowerCase()}.` });
  } catch (err) {
    res.json({ success: false, message: err.message });
  }
});

// ── API: Reset user password ───────────────────────────────────────────────
router.patch('/api/users/:id/reset-password', requireLogin, requireRole('Admin'), async (req, res) => {
  try {
    const { new_password } = req.body;
    if (!new_password || new_password.length < 6) {
      return res.json({ success: false, message: 'Password must be at least 6 characters.' });
    }
    const hash = await bcrypt.hash(new_password, 10);
    await db.query('UPDATE users SET password_hash=? WHERE user_id=?', [hash, req.params.id]);
    res.json({ success: true, message: 'Password reset successfully.' });
  } catch (err) {
    res.json({ success: false, message: err.message });
  }
});

// ── API: Get settings ─────────────────────────────────────────────────────
router.get('/api/settings', requireLogin, requireRole('Admin'), async (req, res) => {
  try {
    const [[settings]] = await db.query('SELECT * FROM payroll_settings LIMIT 1');
    const [depts] = await db.query('SELECT * FROM departments ORDER BY department_name');
    res.json({ success: true, settings, departments: depts });
  } catch (err) {
    res.json({ success: false, message: err.message });
  }
});

// ── API: Update payroll settings ──────────────────────────────────────────
router.put('/api/settings', requireLogin, requireRole('Admin'), async (req, res) => {
  try {
    const { late_deduction_per_minute, absent_deduction_rate, pay_frequency } = req.body;
    await db.query(
      `UPDATE payroll_settings SET
       late_deduction_per_minute=?, absent_deduction_rate=?, pay_frequency=?
       WHERE setting_id=1`,
      [late_deduction_per_minute, absent_deduction_rate, pay_frequency]
    );
    res.json({ success: true, message: 'Settings saved.' });
  } catch (err) {
    res.json({ success: false, message: err.message });
  }
});

// ── API: Add department ───────────────────────────────────────────────────
router.post('/api/departments', requireLogin, requireRole('Admin'), async (req, res) => {
  try {
    const { department_name } = req.body;
    await db.query('INSERT INTO departments (department_name) VALUES (?)', [department_name]);
    res.json({ success: true, message: 'Department added.' });
  } catch (err) {
    res.json({ success: false, message: err.message });
  }
});

module.exports = router;
