// server/routes/performance.js
const express = require('express');
const db      = require('../db');
const { requireLogin, requireRole } = require('../middleware/auth');
const router  = express.Router();

// ── Page routes ────────────────────────────────────────────────────────────
router.get('/performance', requireLogin, requireRole('Admin','HR Officer','Manager'), (req, res) => {
  res.sendFile('performance.html', { root: './public' });
});
router.get('/my-evaluation', requireLogin, (req, res) => {
  res.sendFile('my-evaluation.html', { root: './public' });
});

// ── API: List evaluation cycles ────────────────────────────────────────────
router.get('/api/evaluation-cycles', requireLogin, requireRole('Admin','HR Officer','Manager'), async (req, res) => {
  try {
    const [cycles] = await db.query(
      `SELECT ec.*, CONCAT(e.first_name,' ',e.last_name) AS created_by_name,
              (SELECT COUNT(*) FROM evaluations WHERE cycle_id = ec.cycle_id) AS eval_count
       FROM evaluation_cycles ec
       JOIN users u ON ec.created_by = u.user_id
       LEFT JOIN employees e ON u.employee_id = e.employee_id
       ORDER BY ec.created_at DESC`
    );
    res.json({ success: true, cycles });
  } catch (err) {
    res.json({ success: false, message: err.message });
  }
});

// ── API: Create evaluation cycle ───────────────────────────────────────────
router.post('/api/evaluation-cycles', requireLogin, requireRole('Admin','HR Officer'), async (req, res) => {
  try {
    const { cycle_name, period_start, period_end } = req.body;
    await db.query(
      `INSERT INTO evaluation_cycles (cycle_name, period_start, period_end, status, created_by)
       VALUES (?,?,?,'Open',?)`,
      [cycle_name, period_start, period_end, req.session.user.user_id]
    );
    res.json({ success: true, message: 'Evaluation cycle created.' });
  } catch (err) {
    res.json({ success: false, message: err.message });
  }
});

// ── API: Get evaluations for a cycle ──────────────────────────────────────
router.get('/api/evaluations/:cycleId', requireLogin, requireRole('Admin','HR Officer','Manager'), async (req, res) => {
  try {
    const user = req.session.user;
    let query = `
      SELECT ev.*, CONCAT(e.first_name,' ',e.last_name) AS employee_name,
             d.department_name
      FROM evaluations ev
      JOIN employees e ON ev.employee_id = e.employee_id
      LEFT JOIN departments d ON e.department_id = d.department_id
      WHERE ev.cycle_id = ?
    `;
    const params = [req.params.cycleId];

    if (user.role === 'Manager') {
      query += ' AND e.supervisor_id = ?';
      params.push(user.employee_id);
    }

    const [evals] = await db.query(query, params);
    res.json({ success: true, evaluations: evals });
  } catch (err) {
    res.json({ success: false, message: err.message });
  }
});

// ── API: Submit evaluation ─────────────────────────────────────────────────
router.post('/api/evaluations', requireLogin, requireRole('Admin','HR Officer','Manager'), async (req, res) => {
  try {
    const {
      cycle_id, employee_id,
      work_quality_score, punctuality_score, teamwork_score,
      communication_score, initiative_score, manager_comments, recommendation
    } = req.body;

    const scores = [work_quality_score, punctuality_score, teamwork_score,
                    communication_score, initiative_score].map(Number);
    const overall = (scores.reduce((a,b) => a+b, 0) / scores.length).toFixed(2);

    let rating = 'Satisfactory';
    if (overall >= 4.5) rating = 'Outstanding';
    else if (overall >= 3.5) rating = 'Very Satisfactory';
    else if (overall >= 2.5) rating = 'Satisfactory';
    else if (overall >= 1.5) rating = 'Unsatisfactory';
    else rating = 'Poor';

    await db.query(
      `INSERT INTO evaluations
        (cycle_id, employee_id, evaluator_id, work_quality_score, punctuality_score,
         teamwork_score, communication_score, initiative_score, overall_score,
         overall_rating, manager_comments, recommendation, submitted_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,NOW())
       ON DUPLICATE KEY UPDATE
        work_quality_score=VALUES(work_quality_score),
        punctuality_score=VALUES(punctuality_score),
        teamwork_score=VALUES(teamwork_score),
        communication_score=VALUES(communication_score),
        initiative_score=VALUES(initiative_score),
        overall_score=VALUES(overall_score), overall_rating=VALUES(overall_rating),
        manager_comments=VALUES(manager_comments), recommendation=VALUES(recommendation),
        submitted_at=NOW()`,
      [cycle_id, employee_id, req.session.user.user_id,
       work_quality_score, punctuality_score, teamwork_score,
       communication_score, initiative_score, overall, rating,
       manager_comments, recommendation]
    );

    res.json({ success: true, message: 'Evaluation submitted.' });
  } catch (err) {
    res.json({ success: false, message: err.message });
  }
});

// ── API: My evaluations ────────────────────────────────────────────────────
router.get('/api/my-evaluation', requireLogin, async (req, res) => {
  try {
    const [evals] = await db.query(
      `SELECT ev.*, ec.cycle_name, ec.period_start, ec.period_end
       FROM evaluations ev
       JOIN evaluation_cycles ec ON ev.cycle_id = ec.cycle_id
       WHERE ev.employee_id = ?
       ORDER BY ev.submitted_at DESC`,
      [req.session.user.employee_id]
    );
    res.json({ success: true, evaluations: evals });
  } catch (err) {
    res.json({ success: false, message: err.message });
  }
});

module.exports = router;
