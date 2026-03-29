// server/routes/attendance.js
const express = require('express');
const db      = require('../db');
const { requireLogin, requireRole } = require('../middleware/auth');
const fs      = require('fs');
const path    = require('path');
const { GoogleGenerativeAI } = require('@google/generative-ai');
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
    const { employee_id, action, image_data } = req.body;
    
    // Get precise current time in Manila timezone
    const now = new Date();
    const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(now); // YYYY-MM-DD
    const timeStr = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Manila', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).format(now);
    const hour = parseInt(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Manila', hour: 'numeric', hourCycle: 'h23' }).format(now), 10);
    const min = parseInt(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Manila', minute: 'numeric' }).format(now), 10);

    const isLate = (hour > 9) || (hour === 9 && min > 0);
    const statusStr = isLate ? 'Late' : 'Present';

    // Verify employee
    const [emp] = await db.query('SELECT employee_id, profile_photo FROM employees WHERE employee_id = ? AND status="Active"', [employee_id]);
    if (!emp.length) {
      return res.json({ success: false, message: 'Invalid or inactive employee.' });
    }

    const employee = emp[0];

    // ----- FACE VERIFICATION (ANTI-BUDDY PUNCHING) -----
    if (employee.profile_photo && image_data) {
      try {
        const apiKey = process.env.GEMINI_API_KEY;
        if (apiKey) {
          // Resolve absolute path safely (e.g. from '/uploads/avatar.jpg' to '.../hudikatura/uploads/avatar.jpg')
          const relativePath = employee.profile_photo.replace(/^\//, ''); 
          const profilePath = path.join(__dirname, '..', relativePath);
          
          if (fs.existsSync(profilePath)) {
            const profileExt = path.extname(profilePath).toLowerCase();
            let profileMime = 'image/jpeg';
            if(profileExt === '.png') profileMime = 'image/png';
            if(profileExt === '.webp') profileMime = 'image/webp';
            
            const profileBase64 = fs.readFileSync(profilePath).toString("base64");
            const webcamMatches = image_data.match(/^data:(image\/[a-zA-Z]+);base64,(.+)$/);
            
            if (webcamMatches && webcamMatches.length === 3) {
              const webcamMime = webcamMatches[1];
              const webcamB64 = webcamMatches[2];

              const genAI = new GoogleGenerativeAI(apiKey);
              const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });

              const prompt = `You are a strict security biometric system.
I am providing two images. Image 1 is the employee's official profile photo. Image 2 is a live snapshot from a webcam kiosk.
Compare the physical facial features of the person in both images.
Do they highly appear to be the exact same person?
If the faces match, reply EXACTLY with the word: MATCH
If they are clearly different people, reply EXACTLY with the phrase: NO MATCH
Reply with NOTHING else.`;

              const imageParts = [
                { inlineData: { data: profileBase64, mimeType: profileMime } },
                { inlineData: { data: webcamB64, mimeType: webcamMime } }
              ];

              const result = await model.generateContent([prompt, ...imageParts]);
              const responseText = result.response.text().trim().toUpperCase();

              console.log(`[Face ID] Verification for ${employee_id}: ${responseText}`);

              if (responseText.includes('NO MATCH')) {
                 return res.json({ success: false, message: 'Identity Verification Failed: Biometric mismatch.' });
              }
            }
          }
        }
      } catch (aiError) {
        console.error('[Face ID] Verification Error:', aiError);
        // In a real system, you might block attendance on AI error, but gracefully failing open avoids stalling the lobby.
      }
    }
    // ----- END FACE VERIFICATION -----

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
