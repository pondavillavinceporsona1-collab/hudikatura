// server/routes/employees.js
const express = require('express');
const db      = require('../db');
const { requireLogin, requireRole } = require('../middleware/auth');
const router  = express.Router();

// ── Page routes ────────────────────────────────────────────────────────────
router.get('/employees', requireLogin, requireRole('Admin','HR Officer','Manager'), (req, res) => {
  res.sendFile('employees.html', { root: './public' });
});

router.get('/employees/new', requireLogin, requireRole('Admin','HR Officer'), (req, res) => {
  res.sendFile('employees.html', { root: './public' });
});

// ── API: List employees ────────────────────────────────────────────────────
router.get('/api/employees', requireLogin, requireRole('Admin','HR Officer','Manager'), async (req, res) => {
  try {
    const user = req.session.user;
    let query = `
      SELECT e.employee_id, e.first_name, e.last_name,
             d.department_name, e.position, e.employment_type,
             e.date_hired, e.status, e.email, e.contact_number,
             e.date_of_birth, e.gender, e.civil_status, e.address,
             e.emergency_contact_name, e.emergency_contact_number,
             e.base_salary, e.sss_number, e.philhealth_number,
             e.pagibig_number, e.tin, e.profile_photo,
             e.department_id, e.supervisor_id,
             CONCAT(sup.first_name,' ',sup.last_name) AS supervisor_name
      FROM employees e
      LEFT JOIN departments d ON e.department_id = d.department_id
      LEFT JOIN employees sup ON e.supervisor_id = sup.employee_id
    `;
    const params = [];

    if (user.role === 'Manager') {
      query += ' WHERE e.supervisor_id = ?';
      params.push(user.employee_id);
    }

    query += ' ORDER BY e.last_name, e.first_name';
    const [rows] = await db.query(query, params);
    res.json({ success: true, employees: rows });
  } catch (err) {
    console.error('Employees list error:', err);
    res.json({ success: false, message: 'Could not load employees.' });
  }
});

// ── API: Get single employee ───────────────────────────────────────────────
router.get('/api/employees/:id', requireLogin, async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT e.*, d.department_name,
              CONCAT(sup.first_name,' ',sup.last_name) AS supervisor_name
       FROM employees e
       LEFT JOIN departments d ON e.department_id = d.department_id
       LEFT JOIN employees sup ON e.supervisor_id = sup.employee_id
       WHERE e.employee_id = ?`,
      [req.params.id]
    );
    if (!rows.length) return res.json({ success: false, message: 'Not found.' });
    res.json({ success: true, employee: rows[0] });
  } catch (err) {
    res.json({ success: false, message: err.message });
  }
});

// ── API: Create employee ───────────────────────────────────────────────────
router.post('/api/employees', requireLogin, requireRole('Admin','HR Officer'), async (req, res) => {
  try {
    const {
      first_name, last_name, middle_name, date_of_birth, gender, civil_status,
      contact_number, email, address, emergency_contact_name, emergency_contact_number,
      department_id, position, employment_type, date_hired, supervisor_id,
      base_salary, sss_number, philhealth_number, pagibig_number, tin
    } = req.body;

    // Generate employee ID
    const [lastEmp] = await db.query(
      "SELECT employee_id FROM employees ORDER BY employee_id DESC LIMIT 1"
    );
    let nextNum = 1;
    if (lastEmp.length) {
      const m = lastEmp[0].employee_id.match(/EMP-(\d+)/);
      if (m) nextNum = parseInt(m[1]) + 1;
    }
    const employee_id = `EMP-${String(nextNum).padStart(3, '0')}`;

    await db.query(
      `INSERT INTO employees
        (employee_id, first_name, last_name, middle_name, date_of_birth, gender,
         civil_status, contact_number, email, address, emergency_contact_name,
         emergency_contact_number, department_id, position, employment_type,
         date_hired, supervisor_id, base_salary, sss_number, philhealth_number,
         pagibig_number, tin, status)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'Active')`,
      [employee_id, first_name, last_name, middle_name || null, date_of_birth,
       gender, civil_status || 'Single', contact_number, email, address || null,
       emergency_contact_name || null, emergency_contact_number || null,
       department_id || null, position || null, employment_type || 'Probationary',
       date_hired, supervisor_id || null, base_salary || 0,
       sss_number || null, philhealth_number || null, pagibig_number || null, tin || null]
    );

    res.json({ success: true, employee_id, message: 'Employee added successfully.' });
  } catch (err) {
    console.error('Create employee error:', err);
    res.json({ success: false, message: err.message });
  }
});

// ── API: Update employee ───────────────────────────────────────────────────
router.put('/api/employees/:id', requireLogin, requireRole('Admin','HR Officer'), async (req, res) => {
  try {
    const {
      first_name, last_name, middle_name, date_of_birth, gender, civil_status,
      contact_number, email, address, emergency_contact_name, emergency_contact_number,
      department_id, position, employment_type, date_hired, supervisor_id,
      base_salary, sss_number, philhealth_number, pagibig_number, tin, status
    } = req.body;

    await db.query(
      `UPDATE employees SET
        first_name=?, last_name=?, middle_name=?, date_of_birth=?, gender=?,
        civil_status=?, contact_number=?, email=?, address=?,
        emergency_contact_name=?, emergency_contact_number=?,
        department_id=?, position=?, employment_type=?, date_hired=?,
        supervisor_id=?, base_salary=?, sss_number=?, philhealth_number=?,
        pagibig_number=?, tin=?, status=?
       WHERE employee_id=?`,
      [first_name, last_name, middle_name || null, date_of_birth, gender,
       civil_status, contact_number, email, address || null,
       emergency_contact_name || null, emergency_contact_number || null,
       department_id || null, position || null, employment_type,
       date_hired, supervisor_id || null, base_salary,
       sss_number || null, philhealth_number || null, pagibig_number || null,
       tin || null, status || 'Active', req.params.id]
    );

    res.json({ success: true, message: 'Employee updated successfully.' });
  } catch (err) {
    res.json({ success: false, message: err.message });
  }
});

// ── API: Deactivate employee ───────────────────────────────────────────────
router.patch('/api/employees/:id/deactivate', requireLogin, requireRole('Admin','HR Officer'), async (req, res) => {
  try {
    await db.query(
      "UPDATE employees SET status='Inactive' WHERE employee_id=?",
      [req.params.id]
    );
    res.json({ success: true, message: 'Employee deactivated.' });
  } catch (err) {
    res.json({ success: false, message: err.message });
  }
});

// ── API: List departments ──────────────────────────────────────────────────
router.get('/api/departments', requireLogin, async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM departments ORDER BY department_name');
    res.json({ success: true, departments: rows });
  } catch (err) {
    res.json({ success: false, message: err.message });
  }
});

module.exports = router;
