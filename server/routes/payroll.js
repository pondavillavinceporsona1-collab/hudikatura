// server/routes/payroll.js
const express = require('express');
const db      = require('../db');
const { requireLogin, requireRole } = require('../middleware/auth');
const router  = express.Router();

// ── Page routes ────────────────────────────────────────────────────────────
router.get('/payroll', requireLogin, requireRole('Admin','HR Officer'), (req, res) => {
  res.sendFile('payroll.html', { root: './public' });
});
router.get('/my-payslips', requireLogin, (req, res) => {
  res.sendFile('my-payslips.html', { root: './public' });
});

// ── API: List payroll runs ─────────────────────────────────────────────────
router.get('/api/payroll', requireLogin, requireRole('Admin','HR Officer'), async (req, res) => {
  try {
    const [runs] = await db.query(
      `SELECT pr.*, CONCAT(e.first_name,' ',e.last_name) AS generated_by_name
       FROM payroll_runs pr
       JOIN users u ON pr.generated_by = u.user_id
       LEFT JOIN employees e ON u.employee_id = e.employee_id
       ORDER BY pr.generated_at DESC`
    );
    res.json({ success: true, runs });
  } catch (err) {
    res.json({ success: false, message: err.message });
  }
});

// ── API: Get payroll details for a run ────────────────────────────────────
router.get('/api/payroll/:id', requireLogin, requireRole('Admin','HR Officer'), async (req, res) => {
  try {
    const [details] = await db.query(
      `SELECT pd.*, CONCAT(e.first_name,' ',e.last_name) AS employee_name,
              d.department_name
       FROM payroll_details pd
       JOIN employees e ON pd.employee_id = e.employee_id
       LEFT JOIN departments d ON e.department_id = d.department_id
       WHERE pd.payroll_id = ?
       ORDER BY e.last_name`,
      [req.params.id]
    );
    const [runs] = await db.query('SELECT * FROM payroll_runs WHERE payroll_id = ?', [req.params.id]);
    res.json({ success: true, run: runs[0], details });
  } catch (err) {
    res.json({ success: false, message: err.message });
  }
});

// ── API: Generate payroll ──────────────────────────────────────────────────
router.post('/api/payroll/run', requireLogin, requireRole('Admin','HR Officer'), async (req, res) => {
  try {
    const { period_start, period_end } = req.body;
    const userId = req.session.user.user_id;

    // Get payroll settings
    const [[settings]] = await db.query('SELECT * FROM payroll_settings LIMIT 1');
    const lateDeductPerMin = parseFloat(settings.late_deduction_per_minute);
    const absentRate       = parseFloat(settings.absent_deduction_rate);

    // Get all active employees
    const [employees] = await db.query(
      "SELECT * FROM employees WHERE status = 'Active'"
    );

    // Create payroll run
    const [runResult] = await db.query(
      `INSERT INTO payroll_runs (period_start, period_end, generated_by, status, total_amount)
       VALUES (?,?,?,'Draft',0)`,
      [period_start, period_end, userId]
    );
    const payrollId = runResult.insertId;

    let totalAmount = 0;

    for (const emp of employees) {
      const [attRows] = await db.query(
        `SELECT status, time_in FROM attendance_logs
         WHERE employee_id = ? AND date BETWEEN ? AND ?`,
        [emp.employee_id, period_start, period_end]
      );

      const daysPresent = attRows.filter(r => ['Present','Late'].includes(r.status)).length;
      const daysAbsent  = attRows.filter(r => r.status === 'Absent').length;
      const lateMinutes = attRows.filter(r => r.status === 'Late').reduce((acc, r) => {
        // Default 15 min late if status is Late but no exact time
        return acc + 15;
      }, 0);

      const workingDays = Math.max(daysPresent + daysAbsent, 1);
      const dailyRate   = parseFloat(emp.base_salary) / 22;

      const lateDeduction   = lateMinutes * lateDeductPerMin;
      const absentDeduction = daysAbsent * dailyRate * absentRate;
      const grossPay        = daysPresent * dailyRate;

      // Philippine statutory deductions (simplified)
      const sssDed     = Math.min(grossPay * 0.045, 900);
      const phDed      = Math.min(grossPay * 0.03, 900);
      const pagibigDed = 100;
      const taxableIncome = grossPay - sssDed - phDed - pagibigDed;
      // Simplified withholding tax (monthly bracket)
      let withholdingTax = 0;
      if (taxableIncome > 33333) withholdingTax = (taxableIncome - 33333) * 0.20;

      const netPay = grossPay - lateDeduction - absentDeduction - sssDed - phDed - pagibigDed - withholdingTax;

      await db.query(
        `INSERT INTO payroll_details
          (payroll_id, employee_id, base_salary, days_present, days_absent, late_minutes,
           late_deduction, absent_deduction, gross_pay, sss_deduction, philhealth_deduction,
           pagibig_deduction, withholding_tax, net_pay)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [payrollId, emp.employee_id, emp.base_salary, daysPresent, daysAbsent, lateMinutes,
         lateDeduction.toFixed(2), absentDeduction.toFixed(2), grossPay.toFixed(2),
         sssDed.toFixed(2), phDed.toFixed(2), pagibigDed, withholdingTax.toFixed(2),
         Math.max(netPay, 0).toFixed(2)]
      );

      totalAmount += Math.max(netPay, 0);
    }

    await db.query(
      'UPDATE payroll_runs SET total_amount=? WHERE payroll_id=?',
      [totalAmount.toFixed(2), payrollId]
    );

    res.json({ success: true, payroll_id: payrollId, message: 'Payroll generated successfully.' });
  } catch (err) {
    console.error('Payroll run error:', err);
    res.json({ success: false, message: err.message });
  }
});

// ── API: My payslips ──────────────────────────────────────────────────────
router.get('/api/my-payslips', requireLogin, async (req, res) => {
  try {
    const [slips] = await db.query(
      `SELECT pd.*, pr.period_start, pr.period_end, pr.status AS run_status
       FROM payroll_details pd
       JOIN payroll_runs pr ON pd.payroll_id = pr.payroll_id
       WHERE pd.employee_id = ?
       ORDER BY pr.period_start DESC`,
      [req.session.user.employee_id]
    );
    res.json({ success: true, payslips: slips });
  } catch (err) {
    res.json({ success: false, message: err.message });
  }
});

// ── API: Get payroll settings ─────────────────────────────────────────────
router.get('/api/payroll/settings', requireLogin, requireRole('Admin'), async (req, res) => {
  try {
    const [[settings]] = await db.query('SELECT * FROM payroll_settings LIMIT 1');
    res.json({ success: true, settings });
  } catch (err) {
    res.json({ success: false, message: err.message });
  }
});

module.exports = router;
