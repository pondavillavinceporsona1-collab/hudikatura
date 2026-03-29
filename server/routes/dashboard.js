// server/routes/dashboard.js
// Serves the dashboard page and its data

const express = require('express');
const db      = require('../db');
const { requireLogin } = require('../middleware/auth');
const router  = express.Router();

// ── GET /dashboard ─────────────────────────────────────────────────────────
router.get('/dashboard', requireLogin, (req, res) => {
  res.sendFile('dashboard.html', { root: './public' });
});

// ── GET /api/dashboard/stats ───────────────────────────────────────────────
// Returns stats for the dashboard cards (used by dashboard.html via fetch)
router.get('/api/dashboard/stats', requireLogin, async (req, res) => {
  try {
    const user = req.session.user;
    const stats = {};

    if (['Admin', 'HR Officer'].includes(user.role)) {
      // Total active employees
      const [[empCount]] = await db.query(
        "SELECT COUNT(*) AS count FROM employees WHERE status = 'Active'"
      );
      stats.total_employees = empCount.count;

      // Open HR cases
      const [[caseCount]] = await db.query(
        "SELECT COUNT(*) AS count FROM hr_cases WHERE status NOT IN ('Closed','Archived')"
      );
      stats.open_cases = caseCount.count;

      // Pending leave requests
      const [[leaveCount]] = await db.query(
        "SELECT COUNT(*) AS count FROM leave_requests WHERE status = 'Pending'"
      );
      stats.pending_leaves = leaveCount.count;

      // Today's attendance summary
      const today = new Date().toISOString().slice(0, 10);
      const [[attendToday]] = await db.query(
        "SELECT COUNT(*) AS count FROM attendance_logs WHERE date = ? AND status = 'Present'",
        [today]
      );
      stats.present_today = attendToday.count;

    } else if (user.role === 'Manager') {
      // Manager sees their team's stats
      const [[teamCount]] = await db.query(
        "SELECT COUNT(*) AS count FROM employees WHERE supervisor_id = ? AND status = 'Active'",
        [user.employee_id]
      );
      stats.team_size = teamCount.count;

      const [[pendingLeaves]] = await db.query(
        `SELECT COUNT(*) AS count FROM leave_requests lr
         JOIN employees e ON lr.employee_id = e.employee_id
         WHERE e.supervisor_id = ? AND lr.status = 'Pending'`,
        [user.employee_id]
      );
      stats.pending_leaves = pendingLeaves.count;

    } else {
      // Employee sees their own stats
      const today = new Date().toISOString().slice(0, 10);
      const firstOfMonth = today.slice(0, 8) + '01';

      const [[myAttend]] = await db.query(
        "SELECT COUNT(*) AS count FROM attendance_logs WHERE employee_id = ? AND status = 'Present' AND date >= ?",
        [user.employee_id, firstOfMonth]
      );
      stats.days_present_this_month = myAttend.count;

      const [[myLeaves]] = await db.query(
        "SELECT COUNT(*) AS count FROM leave_requests WHERE employee_id = ? AND status = 'Pending'",
        [user.employee_id]
      );
      stats.pending_leave_requests = myLeaves.count;
    }

    // Recent activity (last 8 timeline events — visible to HR/Admin)
    let recent_activity = [];
    if (['Admin', 'HR Officer'].includes(user.role)) {
      const [activity] = await db.query(
        `SELECT ct.action_type, ct.note, ct.created_at,
                CONCAT(e.first_name, ' ', e.last_name) AS actor_name,
                ct.case_id
         FROM case_timeline ct
         JOIN users u ON ct.created_by = u.user_id
         LEFT JOIN employees e ON u.employee_id = e.employee_id
         ORDER BY ct.created_at DESC
         LIMIT 8`
      );
      recent_activity = activity;
    }

    res.json({ success: true, stats, recent_activity, role: user.role });

  } catch (err) {
    console.error('Dashboard stats error:', err);
    res.json({ success: false, message: 'Could not load stats.' });
  }
});

module.exports = router;
