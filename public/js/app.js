// public/js/app.js
// Shared utilities used across every page in the system.

// ── Toast notification ──────────────────────────────────────────
function showToast(message, type = 'info', duration = 3500) {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    container.className = 'toast-container';
    document.body.appendChild(container);
  }
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.animation = 'toastIn 0.2s ease reverse';
    setTimeout(() => toast.remove(), 200);
  }, duration);
}

// ── Modal helpers ───────────────────────────────────────────────
function openModal(modalId) {
  document.getElementById(modalId)?.classList.add('show');
}
function closeModal(modalId) {
  document.getElementById(modalId)?.classList.remove('show');
}
document.addEventListener('click', (e) => {
  if (e.target.classList.contains('modal-overlay')) {
    e.target.classList.remove('show');
  }
});

// ── Form validation ─────────────────────────────────────────────
function setFieldError(fieldId, message) {
  const field = document.getElementById(fieldId);
  const errorEl = document.getElementById(fieldId + '-error');
  if (field) field.classList.add('error');
  if (errorEl) { errorEl.textContent = message; errorEl.classList.add('show'); }
}
function clearFieldError(fieldId) {
  const field = document.getElementById(fieldId);
  const errorEl = document.getElementById(fieldId + '-error');
  if (field) field.classList.remove('error');
  if (errorEl) errorEl.classList.remove('show');
}
function clearAllErrors(formId) {
  const form = document.getElementById(formId);
  if (!form) return;
  form.querySelectorAll('.form-control.error').forEach(el => el.classList.remove('error'));
  form.querySelectorAll('.form-error.show').forEach(el => el.classList.remove('show'));
}

// ── API fetch helper ────────────────────────────────────────────
async function apiFetch(url, method = 'GET', body = null) {
  const options = {
    method,
    headers: { 'Content-Type': 'application/json' }
  };
  if (body && method !== 'GET') {
    options.body = JSON.stringify(body);
  }
  const res = await fetch(url, options);
  return res.json();
}

// ── Format helpers ──────────────────────────────────────────────
function formatDate(dateStr) {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleDateString('en-PH', {
    year: 'numeric', month: 'short', day: 'numeric'
  });
}
function formatMoney(amount) {
  if (amount == null) return '₱0.00';
  return '₱' + parseFloat(amount).toLocaleString('en-PH', {
    minimumFractionDigits: 2, maximumFractionDigits: 2
  });
}
function timeAgo(dateStr) {
  if (!dateStr) return '';
  const now = new Date();
  const then = new Date(dateStr);
  const diffMs = now - then;
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1)  return 'just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24)  return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7)  return `${diffDay}d ago`;
  return formatDate(dateStr);
}

// ── Set active nav item ─────────────────────────────────────────
function setActiveNav() {
  const path = window.location.pathname;
  document.querySelectorAll('.nav-item').forEach(item => {
    item.classList.remove('active');
    if (item.getAttribute('href') === path) {
      item.classList.add('active');
    }
  });
}

// ── Mobile sidebar toggle ───────────────────────────────────────
function initMobileSidebar() {
  const hamburger = document.querySelector('.hamburger');
  const sidebar = document.querySelector('.sidebar');
  const overlay = document.querySelector('.sidebar-overlay');

  if (hamburger && sidebar) {
    hamburger.addEventListener('click', () => {
      sidebar.classList.toggle('open');
      overlay?.classList.toggle('show');
    });
  }
  if (overlay) {
    overlay.addEventListener('click', () => {
      sidebar?.classList.remove('open');
      overlay.classList.remove('show');
    });
  }
}

// ── Load current user into sidebar ──────────────────────────────
async function loadSidebarUser() {
  try {
    const data = await apiFetch('/api/me');
    if (!data.success) {
      window.location.href = '/login';
      return null;
    }
    const u = data.user;

    const nameEl = document.getElementById('sidebar-user-name');
    const roleEl = document.getElementById('sidebar-user-role');
    const avatarEl = document.getElementById('sidebar-avatar');

    if (nameEl) nameEl.textContent = u.full_name;
    if (roleEl) roleEl.textContent = u.role;
    if (avatarEl) {
      const initials = (u.first_name?.[0] || '') + (u.last_name?.[0] || '');
      avatarEl.textContent = initials.toUpperCase();
    }

    // Hide nav items the user doesn't have access to
    document.querySelectorAll('[data-roles]').forEach(el => {
      const allowed = el.getAttribute('data-roles').split(',').map(r => r.trim());
      if (!allowed.includes(u.role)) {
        el.style.display = 'none';
      }
    });

    return u;
  } catch (err) {
    console.error('Could not load user:', err);
    return null;
  }
}

// ── Initialize Lucide icons ─────────────────────────────────────
function initIcons() {
  if (typeof lucide !== 'undefined') {
    lucide.createIcons();
  }
}

// ── Run on page load ────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  setActiveNav();
  initMobileSidebar();
  initIcons();
  if (document.querySelector('.sidebar')) {
    loadSidebarUser();
  }
});
