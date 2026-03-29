// server/routes/attendance.js
const express = require('express');
const db      = require('../db');
const { requireLogin, requireRole } = require('../middleware/auth');
const fs      = require('fs');
const path    = require('path');
const Jimp    = require('jimp'); // Requires jimp@0.22.10 for stable image filtering API
const { MultiFormatReader, RGBLuminanceSource, BinaryBitmap, HybridBinarizer, DecodeHintType, BarcodeFormat } = require('@zxing/library');
const router  = express.Router();

// ── Page routes ────────────────────────────────────────────────────────────
router.get('/attendance', requireLogin, requireRole('Admin','HR Officer','Manager'), (req, res) => {
  res.sendFile('attendance.html', { root: './public' });
});
router.get('/attendance/leave-requests', requireLogin, requireRole('Admin','HR Officer','Manager'), (req, res) => {
  res.sendFile('attendance.html', { root: './public' });
});
router.get('/my-attendance', requireLogin, (req, res) => {
  res.sendFile('my-attendance.html', { root: './public' });
});
router.get('/scanner', requireLogin, requireRole('Admin','HR Officer'), (req, res) => {
  res.sendFile('scanner.html', { root: './public' });
});

// ── API: Get daily attendance summary ─────────────────────────────────────
router.get('/api/attendance', requireLogin, requireRole('Admin','HR Officer','Manager'), async (req, res) => {
  try {
    const user = req.session.user;
    const date = req.query.date || new Date().toISOString().slice(0,10);

    let query = `
      SELECT a.log_id, a.employee_id, CONCAT(e.first_name,' ',e.last_name) AS full_name,
             d.department_name, a.date, a.time_in, a.time_out, a.status, a.remarks
      FROM attendance_logs a
      JOIN employees e ON a.employee_id = e.employee_id
      LEFT JOIN departments d ON e.department_id = d.department_id
      WHERE a.date = ?
    `;
    const params = [date];

    if (user.role === 'Manager') {
      query += ' AND e.supervisor_id = ?';
      params.push(user.employee_id);
    }
    query += ' ORDER BY e.last_name, e.first_name';

    const [records] = await db.query(query, params);

    // Summary counts
    const present = records.filter(r => r.status === 'Present').length;
    const late    = records.filter(r => r.status === 'Late').length;
    const absent  = records.filter(r => r.status === 'Absent').length;
    const onLeave = records.filter(r => r.status === 'On Leave').length;

    res.json({ success: true, records, summary: { present, late, absent, onLeave } });
  } catch (err) {
    console.error('Attendance list error:', err);
    res.json({ success: false, message: err.message });
  }
});

// ── API: Log attendance ────────────────────────────────────────────────────
router.post('/api/attendance', requireLogin, requireRole('Admin','HR Officer'), async (req, res) => {
  try {
    const { employee_id, date, time_in, time_out, status, remarks } = req.body;
    await db.query(
      `INSERT INTO attendance_logs (employee_id, date, time_in, time_out, status, remarks, logged_by)
       VALUES (?,?,?,?,?,?,?)
       ON DUPLICATE KEY UPDATE time_in=VALUES(time_in), time_out=VALUES(time_out),
         status=VALUES(status), remarks=VALUES(remarks), logged_by=VALUES(logged_by)`,
      [employee_id, date, time_in||null, time_out||null, status, remarks||null, req.session.user.user_id]
    );
    res.json({ success: true, message: 'Attendance logged.' });
  } catch (err) {
    res.json({ success: false, message: err.message });
  }
});

// ── API: Scanner Time In / Time Out ─────────────────────────────────────────
router.post('/api/attendance/scan', requireLogin, requireRole('Admin','HR Officer'), async (req, res) => {
  try {
    const { employee_id, action } = req.body;
    
    // Get precise current time in Manila timezone
    const now = new Date();
    const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(now); // YYYY-MM-DD
    const timeStr = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Manila', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).format(now);
    const hour = parseInt(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Manila', hour: 'numeric', hourCycle: 'h23' }).format(now), 10);
    const min = parseInt(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Manila', minute: 'numeric' }).format(now), 10);

    const isLate = (hour > 9) || (hour === 9 && min > 0);
    const statusStr = isLate ? 'Late' : 'Present';

    // Verify employee
    const [emp] = await db.query('SELECT employee_id FROM employees WHERE employee_id = ? AND status="Active"', [employee_id]);
    if (!emp.length) {
      return res.json({ success: false, message: 'Invalid or inactive employee.' });
    }

    if (action === 'time_in') {
      const [existing] = await db.query('SELECT log_id FROM attendance_logs WHERE employee_id = ? AND date = ?', [employee_id, date]);
      if (existing.length) {
        return res.json({ success: false, message: 'Employee has already timed in today.' });
      }
      
      await db.query(`
        INSERT INTO attendance_logs (employee_id, date, time_in, status, logged_by)
        VALUES (?, ?, ?, ?, ?)
      `, [employee_id, date, timeStr, statusStr, req.session.user.user_id]);
      
      return res.json({ success: true, message: `Successfully Timed In at ${timeStr}` });
      
    } else if (action === 'time_out') {
      const [existing] = await db.query('SELECT log_id, time_out FROM attendance_logs WHERE employee_id = ? AND date = ?', [employee_id, date]);
      if (!existing.length) {
        return res.json({ success: false, message: 'Employee must time in first.' });
      }
      if (existing[0].time_out) {
        return res.json({ success: false, message: 'Employee has already timed out.' });
      }
      
      await db.query('UPDATE attendance_logs SET time_out = ? WHERE log_id = ?', [timeStr, existing[0].log_id]);
      return res.json({ success: true, message: `Successfully Timed Out at ${timeStr}` });
    } else {
      return res.json({ success: false, message: 'Invalid scan action.' });
    }
  } catch (err) {
    console.error('Scan Error:', err);
    res.json({ success: false, message: 'Database error occurred.' });
  }
});

// ── API: Server-Side Continuous Stream Decoding Engine ─────────────────────
// The frontend calls this endpoint continuously over 1080p frame snapshots.
// We leverage Jimp contrast matrix + node zxing TRY_HARDER exhaustive decoding 
// to read extremely far away ID barcodes impossible for browsers to read.
router.post('/api/attendance/detect-id', async (req, res) => {
  try {
    const { image_data } = req.body;
    if (!image_data) {
      return res.json({ success: false, decodedText: null });
    }

    const webcamMatches = image_data.match(/^data:image\/[a-zA-Z]+;base64,(.+)$/);
    if (!webcamMatches || webcamMatches.length !== 2) {
      return res.json({ success: false, decodedText: null });
    }

    const buffer = Buffer.from(webcamMatches[1], 'base64');
    const image = await Jimp.read(buffer);
    
    // Core Engine Tweak: Grayscale removes color artifacts. Note: Heavily increasing contrast
    // blows out backlit phone screens, so we let the HybridBinarizer handle local contrast natively!
    image.greyscale();

    const width = image.bitmap.width;
    const height = image.bitmap.height;
    const rawImageData = image.bitmap.data;
    
    // Convert RGBA from Jimp to 32 bit ARGB array for ZXing LuminanceSource
    const pixels = new Int32Array(width * height);
    for (let i = 0; i < width * height; i++) {
        const r = rawImageData[i * 4];
        const g = rawImageData[i * 4 + 1];
        const b = rawImageData[i * 4 + 2];
        const a = rawImageData[i * 4 + 3];
        pixels[i] = (a << 24) | (r << 16) | (g << 8) | b;
    }

    const luminanceSource = new RGBLuminanceSource(pixels, width, height);
    const binaryBitmap = new BinaryBitmap(new HybridBinarizer(luminanceSource));
    
    // Exhaustive Scanning Configuration
    const reader = new MultiFormatReader();
    const hints = new Map();
    hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.CODE_128, BarcodeFormat.CODE_39]);
    hints.set(DecodeHintType.TRY_HARDER, true); 
    reader.setHints(hints);

    const result = reader.decode(binaryBitmap);
    const decodedText = result.getText();

    if (decodedText && decodedText.startsWith('EMP-')) {
       return res.json({ success: true, decodedText });
    }

    return res.json({ success: false, decodedText: null });

  } catch (err) {
    // A NotFoundException from ZXing throws as an Error here when a barcode isn't in frame, this is completely normal
    return res.json({ success: false, decodedText: null });
  }
});

// ── API: My attendance ─────────────────────────────────────────────────────
router.get('/api/my-attendance', requireLogin, async (req, res) => {
  try {
    const user = req.session.user;
    const month = req.query.month || new Date().toISOString().slice(0,7);
    const [records] = await db.query(
      `SELECT * FROM attendance_logs
       WHERE employee_id = ? AND DATE_FORMAT(date,'%Y-%m') = ?
       ORDER BY date`,
      [user.employee_id, month]
    );
    const present = records.filter(r => r.status === 'Present').length;
    const late    = records.filter(r => r.status === 'Late').length;
    const absent  = records.filter(r => r.status === 'Absent').length;
    const onLeave = records.filter(r => r.status === 'On Leave').length;
    res.json({ success: true, records, summary: { present, late, absent, onLeave } });
  } catch (err) {
    res.json({ success: false, message: err.message });
  }
});

// ── API: List leave requests ───────────────────────────────────────────────
router.get('/api/leave-requests', requireLogin, async (req, res) => {
  try {
    const user = req.session.user;
    let query = `
      SELECT lr.*, CONCAT(e.first_name,' ',e.last_name) AS employee_name,
             d.department_name
      FROM leave_requests lr
      JOIN employees e ON lr.employee_id = e.employee_id
      LEFT JOIN departments d ON e.department_id = d.department_id
    `;
    const params = [];

    if (user.role === 'Employee') {
      query += ' WHERE lr.employee_id = ?';
      params.push(user.employee_id);
    } else if (user.role === 'Manager') {
      query += ' WHERE e.supervisor_id = ?';
      params.push(user.employee_id);
    }
    query += ' ORDER BY lr.created_at DESC';

    const [rows] = await db.query(query, params);
    res.json({ success: true, requests: rows });
  } catch (err) {
    res.json({ success: false, message: err.message });
  }
});

// ── API: File leave request ────────────────────────────────────────────────
router.post('/api/leave-requests', requireLogin, async (req, res) => {
  try {
    const user = req.session.user;
    const { leave_type, start_date, end_date, reason } = req.body;
    await db.query(
      `INSERT INTO leave_requests (employee_id, leave_type, start_date, end_date, reason, status)
       VALUES (?,?,?,?,?,'Pending')`,
      [user.employee_id, leave_type, start_date, end_date, reason]
    );
    res.json({ success: true, message: 'Leave request submitted.' });
  } catch (err) {
    res.json({ success: false, message: err.message });
  }
});

// ── API: Approve / Reject leave request ───────────────────────────────────
router.patch('/api/leave-requests/:id', requireLogin, requireRole('Admin','HR Officer','Manager'), async (req, res) => {
  try {
    const { status } = req.body;
    if (!['Approved','Rejected'].includes(status)) {
      return res.json({ success: false, message: 'Invalid status.' });
    }
    await db.query(
      `UPDATE leave_requests SET status=?, reviewed_by=?, reviewed_at=NOW()
       WHERE leave_id=?`,
      [status, req.session.user.user_id, req.params.id]
    );
    res.json({ success: true, message: `Leave request ${status.toLowerCase()}.` });
  } catch (err) {
    res.json({ success: false, message: err.message });
  }
});

module.exports = router;
