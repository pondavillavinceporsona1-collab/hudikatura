// public/js/sidebar.js
// Injects the sidebar HTML into every page that has a <nav class="sidebar"></nav> placeholder.
// This avoids repeating 40+ lines of sidebar markup in every single HTML file.

function renderSidebar() {
  const sidebar = document.querySelector('.sidebar');
  if (!sidebar) return;

  sidebar.innerHTML = `
    <div class="sidebar-logo">
      <div class="logo-mark">H</div>
      <div><h1>Hudikatura</h1><span>HR Management</span></div>
    </div>
    <div class="sidebar-user">
      <div class="avatar" id="sidebar-avatar">?</div>
      <div class="user-info">
        <div class="user-name" id="sidebar-user-name">Loading...</div>
        <div class="user-role" id="sidebar-user-role"></div>
      </div>
    </div>
    <nav class="sidebar-nav">
      <div class="nav-section-label">Main</div>
      <a href="/dashboard" class="nav-item"><span class="icon"><i data-lucide="layout-dashboard"></i></span> Dashboard</a>
      <div class="nav-section-label" data-roles="Admin, HR Officer, Manager">Modules</div>
      <a href="/employees" class="nav-item" data-roles="Admin, HR Officer, Manager"><span class="icon"><i data-lucide="users"></i></span> Employee Records</a>
      <a href="/attendance" class="nav-item" data-roles="Admin, HR Officer, Manager"><span class="icon"><i data-lucide="clock"></i></span> Attendance</a>
      <a href="/scanner" class="nav-item" data-roles="Admin, HR Officer"><span class="icon"><i data-lucide="scan-line"></i></span> Scanner Kiosk</a>
      <a href="/payroll" class="nav-item" data-roles="Admin, HR Officer"><span class="icon"><i data-lucide="wallet"></i></span> Payroll</a>
      <a href="/performance" class="nav-item" data-roles="Admin, HR Officer, Manager"><span class="icon"><i data-lucide="star"></i></span> Performance</a>
      <a href="/cases" class="nav-item" data-roles="Admin, HR Officer"><span class="icon"><i data-lucide="folder-open"></i></span> HR Cases</a>
      <div class="nav-section-label" data-roles="Employee">My Records</div>
      <a href="/my-attendance" class="nav-item" data-roles="Employee"><span class="icon"><i data-lucide="clock"></i></span> My Attendance</a>
      <a href="/my-payslips" class="nav-item" data-roles="Employee"><span class="icon"><i data-lucide="wallet"></i></span> My Payslips</a>
      <a href="/my-evaluation" class="nav-item" data-roles="Employee"><span class="icon"><i data-lucide="star"></i></span> My Evaluation</a>
      <a href="/my-cases" class="nav-item" data-roles="Employee"><span class="icon"><i data-lucide="folder-open"></i></span> My Cases</a>
      <div class="nav-section-label" data-roles="Admin">Administration</div>
      <a href="/users" class="nav-item" data-roles="Admin"><span class="icon"><i data-lucide="shield"></i></span> User Accounts</a>
      <a href="/settings" class="nav-item" data-roles="Admin"><span class="icon"><i data-lucide="settings"></i></span> Settings</a>
    </nav>
    <div class="sidebar-footer"><a href="/logout"><i data-lucide="log-out"></i> Sign Out</a></div>
  `;
}

// Auto-run on load
document.addEventListener('DOMContentLoaded', () => {
  renderSidebar();

  // Load the AI chatbot widget on every page with a sidebar
  if (document.querySelector('.sidebar') && !document.getElementById('hudi-chat')) {
    const script = document.createElement('script');
    script.src = '/js/chatbot.js';
    document.body.appendChild(script);
  }
});

