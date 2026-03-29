// server/routes/cases.js
const express = require('express');
const db      = require('../db');
const { requireLogin, requireRole } = require('../middleware/auth');
const router  = express.Router();

// ── Page routes ────────────────────────────────────────────────────────────
router.get('/cases',       requireLogin, requireRole('Admin','HR Officer'), (req, res) => {
  res.sendFile('cases.html', { root: './public' });
});
router.get('/cases/new',   requireLogin, requireRole('Admin','HR Officer'), (req, res) => {
  res.sendFile('cases.html', { root: './public' });
});
router.get('/my-cases',    requireLogin, (req, res) => {
  res.sendFile('my-cases.html', { root: './public' });
});
router.get('/my-cases/new', requireLogin, (req, res) => {
  res.sendFile('my-cases.html', { root: './public' });
});

// ── API: List cases ────────────────────────────────────────────────────────
router.get('/api/cases', requireLogin, requireRole('Admin','HR Officer'), async (req, res) => {
  try {
    const [cases] = await db.query(
      `SELECT c.*, CONCAT(e.first_name,' ',e.last_name) AS subject_name,
              d.department_name,
              CONCAT(f.first_name,' ',f.last_name) AS filed_by_name
       FROM hr_cases c
       JOIN employees e ON c.employee_subject_id = e.employee_id
       LEFT JOIN departments d ON c.department_id = d.department_id
       JOIN users u ON c.filed_by = u.user_id
       LEFT JOIN employees f ON u.employee_id = f.employee_id
       ORDER BY c.created_at DESC`
    );
    res.json({ success: true, cases });
  } catch (err) {
    res.json({ success: false, message: err.message });
  }
});

// ── API: Get single case ───────────────────────────────────────────────────
router.get('/api/cases/:id', requireLogin, async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT c.*, CONCAT(e.first_name,' ',e.last_name) AS subject_name,
              d.department_name
       FROM hr_cases c
       JOIN employees e ON c.employee_subject_id = e.employee_id
       LEFT JOIN departments d ON c.department_id = d.department_id
       WHERE c.case_id = ?`,
      [req.params.id]
    );
    if (!rows.length) return res.json({ success: false, message: 'Case not found.' });

    const [timeline] = await db.query(
      `SELECT ct.*, CONCAT(e.first_name,' ',e.last_name) AS actor_name
       FROM case_timeline ct
       JOIN users u ON ct.created_by = u.user_id
       LEFT JOIN employees e ON u.employee_id = e.employee_id
       WHERE ct.case_id = ?
       ORDER BY ct.created_at ASC`,
      [req.params.id]
    );

    res.json({ success: true, case: rows[0], timeline });
  } catch (err) {
    res.json({ success: false, message: err.message });
  }
});

// ── API: File a case ───────────────────────────────────────────────────────
router.post('/api/cases', requireLogin, requireRole('Admin','HR Officer'), async (req, res) => {
  try {
    const {
      case_title, case_type, priority, incident_date,
      description, employee_subject_id, department_id
    } = req.body;

    const year = new Date().getFullYear();
    const [[{ cnt }]] = await db.query(
      "SELECT COUNT(*) AS cnt FROM hr_cases WHERE case_id LIKE ?",
      [`CASE-${year}-%`]
    );
    const caseId = `CASE-${year}-${String(parseInt(cnt)+1).padStart(4,'0')}`;

    await db.query(
      `INSERT INTO hr_cases
        (case_id, case_title, case_type, priority, incident_date, description,
         employee_subject_id, filed_by, department_id, status)
       VALUES (?,?,?,?,?,?,?,?,?,'Filed')`,
      [caseId, case_title, case_type, priority||'Medium', incident_date,
       description, employee_subject_id, req.session.user.user_id, department_id||null]
    );

    // Log timeline entry
    await db.query(
      `INSERT INTO case_timeline (case_id, action_type, note, new_status, created_by)
       VALUES (?,'CASE_FILED','Case has been filed.','Filed',?)`,
      [caseId, req.session.user.user_id]
    );

    res.json({ success: true, case_id: caseId, message: 'Case filed successfully.' });
  } catch (err) {
    console.error('File case error:', err);
    res.json({ success: false, message: err.message });
  }
});

// ── API: Update case status / add timeline entry ───────────────────────────
router.patch('/api/cases/:id', requireLogin, requireRole('Admin','HR Officer'), async (req, res) => {
  try {
    const { status, note, resolution_type, resolution_details } = req.body;
    const [[oldCase]] = await db.query('SELECT status FROM hr_cases WHERE case_id=?', [req.params.id]);
    if (!oldCase) return res.json({ success: false, message: 'Case not found.' });

    await db.query(
      `UPDATE hr_cases SET status=?, resolution_type=COALESCE(?,resolution_type),
       resolution_details=COALESCE(?,resolution_details), updated_at=NOW()
       WHERE case_id=?`,
      [status, resolution_type||null, resolution_details||null, req.params.id]
    );

    await db.query(
      `INSERT INTO case_timeline
        (case_id, action_type, note, old_status, new_status, created_by)
       VALUES (?,?,?,?,?,?)`,
      [req.params.id, 'STATUS_CHANGED', note||null, oldCase.status, status, req.session.user.user_id]
    );

    res.json({ success: true, message: 'Case updated.' });
  } catch (err) {
    res.json({ success: false, message: err.message });
  }
});

// ── API: My cases (employee files complaint) ──────────────────────────────
router.get('/api/my-cases', requireLogin, async (req, res) => {
  try {
    const [cases] = await db.query(
      `SELECT c.case_id, c.case_title, c.case_type, c.priority,
              c.incident_date, c.status, c.created_at
       FROM hr_cases c
       WHERE c.employee_subject_id = ? OR c.filed_by = ?
       ORDER BY c.created_at DESC`,
      [req.session.user.employee_id, req.session.user.user_id]
    );
    res.json({ success: true, cases });
  } catch (err) {
    res.json({ success: false, message: err.message });
  }
});

// ── API: Employee files a complaint ───────────────────────────────────────
router.post('/api/my-cases', requireLogin, async (req, res) => {
  try {
    const user = req.session.user;
    const { case_title, case_type, incident_date, description } = req.body;

    const year = new Date().getFullYear();
    const [[{ cnt }]] = await db.query(
      "SELECT COUNT(*) AS cnt FROM hr_cases WHERE case_id LIKE ?",
      [`CASE-${year}-%`]
    );
    const caseId = `CASE-${year}-${String(parseInt(cnt)+1).padStart(4,'0')}`;

    await db.query(
      `INSERT INTO hr_cases
        (case_id, case_title, case_type, priority, incident_date, description,
         employee_subject_id, filed_by, status)
       VALUES (?,?,?,'Medium',?,?,?,?,'Filed')`,
      [caseId, case_title, case_type, incident_date, description,
       user.employee_id, user.user_id]
    );

    await db.query(
      `INSERT INTO case_timeline (case_id, action_type, note, new_status, created_by)
       VALUES (?,'CASE_FILED','Case filed by employee.','Filed',?)`,
      [caseId, user.user_id]
    );

    res.json({ success: true, case_id: caseId, message: 'Complaint submitted.' });
  } catch (err) {
    res.json({ success: false, message: err.message });
  }
});

module.exports = router;
