// server/middleware/auth.js
// These functions protect pages from users who aren't logged in
// or don't have the right role.
//
// HOW TO USE:
//   requireLogin        — any logged-in user can access
//   requireRole('Admin')       — only Admins
//   requireRole('Admin', 'HR Officer') — Admins OR HR Officers

function requireLogin(req, res, next) {
  if (req.session && req.session.user) {
    return next(); // they're logged in, continue
  }
  // Not logged in — send them to the login page
  res.redirect('/login?error=Please+log+in+to+continue');
}

function requireRole(...roles) {
  // Flatten so both requireRole('Admin','HR') and requireRole(['Admin','HR']) work
  const allowed = roles.flat();

  return function (req, res, next) {
    if (!req.session || !req.session.user) {
      return res.redirect('/login?error=Please+log+in+to+continue');
    }
    if (allowed.includes(req.session.user.role)) {
      return next(); // correct role, continue
    }
    // Wrong role — show a forbidden page
    res.status(403).send(`
      <html>
      <head><title>Access Denied — Hudikatura HR</title></head>
      <body style="font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;background:#f5f5f5;">
        <div style="text-align:center;background:#fff;padding:2rem 3rem;border-radius:12px;box-shadow:0 2px 12px rgba(0,0,0,0.1);">
          <h2 style="color:#c0392b;">⛔ Access Denied</h2>
          <p>You don't have permission to view this page.</p>
          <p style="color:#888;font-size:0.9rem;">Required role: ${allowed.join(' or ')}</p>
          <a href="/dashboard" style="display:inline-block;margin-top:1rem;padding:0.5rem 1.5rem;background:#1a1a2e;color:#fff;border-radius:6px;text-decoration:none;">Go to Dashboard</a>
        </div>
      </body>
      </html>
    `);
  };
}

module.exports = { requireLogin, requireRole };
