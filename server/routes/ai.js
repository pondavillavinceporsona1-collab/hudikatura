// server/routes/ai.js
// AI HR Assistant — powered by Google Gemini

const router = require('express').Router();
const db = require('../db');
const { requireLogin } = require('../middleware/auth');
const { GoogleGenerativeAI } = require('@google/generative-ai');

// ── System prompt that defines the AI assistant's personality ──────────────
const SYSTEM_PROMPT = `You are "Hudi", the AI HR Assistant for Hudikatura HR Management System.
You work for a Philippine-based company. You help employees, HR officers, managers, and admins with HR-related questions.

Your personality:
- Friendly, professional, and concise
- You speak in English but understand Filipino/Tagalog
- You use peso (₱) for currency
- Keep answers SHORT (2-4 sentences max) unless the user asks for details
- Use bullet points for lists
- If asked something unrelated to HR, politely redirect

You have access to REAL company data that will be provided as context with each question.
When data is provided, use it to give accurate answers. Never make up employee names or numbers.
If no data is available for a question, say so honestly.

The system has these modules: Employee Records, Attendance & Leave, Payroll, Performance Evaluation, and HR Cases.
Roles in the system: Admin, HR Officer, Manager, Employee.`;

// ── Helper: gather relevant DB context based on the user's question ───────
async function gatherContext(user) {
  const ctx = [];
  const today = new Date().toLocaleString('en-CA', { timeZone: 'Asia/Manila' }).slice(0, 10); // YYYY-MM-DD
  
  try {
    const role = user.role;
    const empId = user.employee_id;

    if (role === 'Admin' || role === 'HR Officer') {
      // General Company Overview
      const [empCount] = await db.query('SELECT COUNT(*) as total, SUM(status="Active") as active FROM employees');
      ctx.push(`Company Overview: ${empCount[0].total} total employees, ${empCount[0].active} active.`);

      // All Employees
      const [employees] = await db.query(`
        SELECT e.employee_id, e.first_name, e.last_name, e.position, e.status, d.department_name
        FROM employees e LEFT JOIN departments d ON e.department_id = d.department_id
        ORDER BY e.last_name
      `);
      ctx.push('All Employees Database:\\n' + employees.map(e => `- ${e.employee_id}: ${e.first_name} ${e.last_name} | ${e.position} in ${e.department_name || 'N/A'} | Status: ${e.status}`).join('\\n'));

      // Today's Attendance
      const [attendance] = await db.query(`
        SELECT e.first_name, e.last_name, a.status, a.time_in, a.time_out
        FROM employees e
        LEFT JOIN attendance_logs a ON e.employee_id = a.employee_id AND a.date = ?
        WHERE e.status = 'Active'
      `, [today]);
      ctx.push("Today's Attendance List (" + today + "):\\n" + attendance.map(a => `- ${a.first_name} ${a.last_name}: ${a.status || 'No Record'} (In: ${a.time_in || 'N/A'}, Out: ${a.time_out || 'N/A'})`).join('\\n'));

      // Pending Leaves
      const [leaves] = await db.query(`
        SELECT CONCAT(e.first_name, ' ', e.last_name) as name, lr.leave_type, lr.start_date, lr.end_date
        FROM leave_requests lr JOIN employees e ON lr.employee_id = e.employee_id
        WHERE lr.status = 'Pending'
      `);
      if(leaves.length) ctx.push('Pending Leave Requests:\\n' + leaves.map(l => `- ${l.name}: ${l.leave_type} (${new Date(l.start_date).toLocaleDateString()} to ${new Date(l.end_date).toLocaleDateString()})`).join('\\n'));

      // HR Cases
      const [cases] = await db.query(`
        SELECT c.case_id, c.case_title, c.priority, c.status, CONCAT(e.first_name, ' ', e.last_name) as subject
        FROM hr_cases c LEFT JOIN employees e ON c.employee_subject_id = e.employee_id
        WHERE c.status != 'Archived' AND c.status != 'Closed'
      `);
      if(cases.length) ctx.push('Open HR Cases:\\n' + cases.map(c => `- ${c.case_id}: "${c.case_title}" | Subject: ${c.subject || 'N/A'} | Priority: ${c.priority} | Status: ${c.status}`).join('\\n'));
      
      // Payroll Runs
      const [payrolls] = await db.query(`SELECT period_start, period_end, status, total_amount FROM payroll_runs ORDER BY generated_at DESC LIMIT 2`);
      if(payrolls.length) ctx.push('Recent Payroll Runs:\\n' + payrolls.map(p => `- Period ${new Date(p.period_start).toLocaleDateString()} - ${new Date(p.period_end).toLocaleDateString()} | Total: ₱${parseFloat(p.total_amount||0).toLocaleString()} | Status: ${p.status}`).join('\\n'));
    } 
    else if (role === 'Manager') {
      // Find Manager's department
      const [deptInfo] = await db.query('SELECT department_id, department_name FROM departments WHERE manager_id = ? OR department_id = (SELECT department_id FROM employees WHERE employee_id = ? LIMIT 1)', [empId, empId]);
      
      let deptId = null;
      if (deptInfo.length) {
        deptId = deptInfo[0].department_id;
        ctx.push(`You manage the ${deptInfo[0].department_name} department.`);
      }

      if (deptId) {
        // Department Employees
        const [employees] = await db.query(`
          SELECT employee_id, first_name, last_name, position, status
          FROM employees WHERE department_id = ? ORDER BY last_name
        `, [deptId]);
        ctx.push('Employees in your department:\\n' + employees.map(e => `- ${e.employee_id}: ${e.first_name} ${e.last_name} | ${e.position} | Status: ${e.status}`).join('\\n'));

        // Today's Attendance in Dept
        const [attendance] = await db.query(`
          SELECT e.first_name, e.last_name, a.status, a.time_in, a.time_out
          FROM employees e
          LEFT JOIN attendance_logs a ON e.employee_id = a.employee_id AND a.date = ?
          WHERE e.department_id = ? AND e.status = 'Active'
        `, [today, deptId]);
        ctx.push("Today's Department Attendance (" + today + "):\\n" + attendance.map(a => `- ${a.first_name} ${a.last_name}: ${a.status || 'No Record'} (In: ${a.time_in || 'N/A'})`).join('\\n'));

        // Pending Leaves in Dept
        const [leaves] = await db.query(`
          SELECT CONCAT(e.first_name, ' ', e.last_name) as name, lr.leave_type, lr.start_date, lr.end_date
          FROM leave_requests lr JOIN employees e ON lr.employee_id = e.employee_id
          WHERE lr.status = 'Pending' AND e.department_id = ?
        `, [deptId]);
        if(leaves.length) ctx.push('Pending Leave Requests for approval:\\n' + leaves.map(l => `- ${l.name}: ${l.leave_type} (${new Date(l.start_date).toLocaleDateString()} to ${new Date(l.end_date).toLocaleDateString()})`).join('\\n'));
      }
      
      // Personal Info for Manager
      const [myInfo] = await db.query(`SELECT base_salary, position FROM employees WHERE employee_id = ?`, [empId]);
      if(myInfo.length) ctx.push(`Your Personal Profile: Position: ${myInfo[0].position} | Base Salary: ₱${parseFloat(myInfo[0].base_salary || 0).toLocaleString()}`);
    } 
    else if (role === 'Employee') {
      const [myInfo] = await db.query(`
        SELECT e.first_name, e.last_name, e.position, e.base_salary, e.date_hired, d.department_name 
        FROM employees e LEFT JOIN departments d ON e.department_id = d.department_id WHERE e.employee_id = ?
      `, [empId]);
      if (myInfo.length) {
        const m = myInfo[0];
        ctx.push(`Your Private Profile: Name: ${m.first_name} ${m.last_name} | Position: ${m.position} | Department: ${m.department_name || 'N/A'} | Base Salary: ₱${parseFloat(m.base_salary || 0).toLocaleString()} | Hired: ${new Date(m.date_hired).toLocaleDateString()}`);
      }

      // My Attendance This Month
      const monthStart = today.slice(0, 8) + '01';
      const [attSummary] = await db.query(`
        SELECT SUM(status='Late') as late, SUM(status='Absent') as absent
        FROM attendance_logs WHERE employee_id = ? AND date BETWEEN ? AND ?
      `, [empId, monthStart, today]);
      if(attSummary[0]) ctx.push(`Your Attendance this month: Lates: ${attSummary[0].late || 0}, Absences: ${attSummary[0].absent || 0}`);

      // My Active Cases
      if (empId) {
        const [cases] = await db.query(`SELECT case_title, status FROM hr_cases WHERE filed_by = (SELECT user_id FROM users WHERE employee_id = ?)`, [empId]);
        if(cases.length) ctx.push('Your Filed HR Cases:\\n' + cases.map(c => `- "${c.case_title}" | Status: ${c.status}`).join('\\n'));
      }
    }

  } catch (err) {
    console.error('AI context gathering error:', err);
  }

  return ctx.join('\\n\\n');
}

// ── Chat endpoint ─────────────────────────────────────────────────────────
router.post('/api/ai/chat', requireLogin, async (req, res) => {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.json({
        success: false,
        message: 'AI is not configured. Please add GEMINI_API_KEY to your .env file.'
      });
    }

    const { message, history } = req.body;
    if (!message || !message.trim()) {
      return res.json({ success: false, message: 'Please type a message.' });
    }

    const user = req.session.user;

    // Gather database context relevant to the role
    const dbContext = await gatherContext(user);

    // Build the conversation for Gemini
    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({
      model: 'gemini-2.5-flash',
      systemInstruction: SYSTEM_PROMPT
    });

    // Build chat history
    const chatHistory = [];

    // Add previous messages if any (excluding the current one which might be at the end of the array)
    if (history && history.length) {
      // Since the frontend pushes the current message into history before sending, 
      // we remove the last item if it's a 'user' message with the same content.
      let priorHistory = [...history];
      if (priorHistory.length > 0 && priorHistory[priorHistory.length - 1].role === 'user') {
        priorHistory.pop();
      }

      for (const msg of priorHistory.slice(-10)) { // Keep last 10 messages for context
        chatHistory.push({
          role: msg.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: msg.content }]
        });
      }
    }

    // Build the user message with context
    const contextualMessage = `
[SYSTEM CONTEXT - Current user: ${user.full_name || user.email} (${user.role})]
[TIME: ${new Date().toLocaleString('en-PH', { timeZone: 'Asia/Manila' })}]

${dbContext ? `[DATABASE CONTEXT]\n${dbContext}\n` : ''}
[USER QUESTION]
${message.trim()}`;

    const chat = model.startChat({
      history: chatHistory
    });

    const result = await chat.sendMessage(contextualMessage);
    const reply = result.response.text();

    res.json({ success: true, reply });

  } catch (err) {
    console.error('AI Chat Error:', err);
    res.json({
      success: false,
      message: err.message.includes('API_KEY')
        ? 'Invalid Gemini API key. Please check your .env file.'
        : 'AI service temporarily unavailable. Please try again.'
    });
  }
});

module.exports = router;
