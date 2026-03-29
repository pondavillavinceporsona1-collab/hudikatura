// server/index.js
// This is the main server file. Run this with: node server/index.js
// or: npm run dev (uses nodemon for auto-restart on file changes)

require('dotenv').config();
const express        = require('express');
const session        = require('express-session');
const path           = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// ── Middleware Setup ────────────────────────────────────────────────────────

// Parse JSON bodies (for fetch/AJAX requests)
app.use(express.json({ limit: '50mb' }));

// Parse form submissions
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// Serve static files (HTML, CSS, JS, images) from the /public folder
app.use(express.static(path.join(__dirname, '../public')));

// Serve uploaded files
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// Session management (keeps users logged in between page loads)
app.use(session({
  secret: process.env.SESSION_SECRET || 'hudikatura-secret',
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: false,      // set to true in production with HTTPS
    maxAge: 8 * 60 * 60 * 1000  // 8 hours
  }
}));

// Make session user available to all routes
app.use((req, res, next) => {
  res.locals.user = req.session.user || null;
  next();
});

// ── API: Get current session user (used by all pages) ─────────────────────
app.get('/api/me', (req, res) => {
  if (req.session && req.session.user) {
    res.json({ success: true, user: req.session.user });
  } else {
    res.json({ success: false });
  }
});

// ── Routes ─────────────────────────────────────────────────────────────────
app.use('/', require('./routes/auth'));
app.use('/', require('./routes/dashboard'));
app.use('/', require('./routes/employees'));
app.use('/', require('./routes/attendance'));
app.use('/', require('./routes/payroll'));
app.use('/', require('./routes/performance'));
app.use('/', require('./routes/cases'));
app.use('/', require('./routes/admin'));
app.use('/', require('./routes/ai'));

// Redirect root to login
app.get('/', (req, res) => {
  if (req.session && req.session.user) {
    res.redirect('/dashboard');
  } else {
    res.redirect('/login');
  }
});

// 404 fallback
app.use((req, res) => {
  res.status(404).send(`
    <html>
    <head><title>Page Not Found — Hudikatura HR</title></head>
    <body style="font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;background:#f5f5f5;">
      <div style="text-align:center;background:#fff;padding:2rem 3rem;border-radius:12px;box-shadow:0 2px 12px rgba(0,0,0,0.1);">
        <h2>404 — Page Not Found</h2>
        <p>The page you're looking for doesn't exist yet, or the URL is wrong.</p>
        <a href="/dashboard" style="display:inline-block;margin-top:1rem;padding:0.5rem 1.5rem;background:#1a1a2e;color:#fff;border-radius:6px;text-decoration:none;">Go to Dashboard</a>
      </div>
    </body>
    </html>
  `);
});

// ── Start Server ───────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log('');
  console.log('╔══════════════════════════════════════════╗');
  console.log('║       HUDIKATURA HR — SERVER READY       ║');
  console.log(`║   Open: http://localhost:${PORT}             ║`);
  console.log('╚══════════════════════════════════════════╝');
  console.log('');
  console.log('  Test accounts (password: Password123!):');
  console.log('  Admin    → admin@hudikatura.com');
  console.log('  HR       → maria.santos@hudikatura.com');
  console.log('  Manager  → jose.reyes@hudikatura.com');
  console.log('  Employee → ana.cruz@hudikatura.com');
  console.log('');
});
