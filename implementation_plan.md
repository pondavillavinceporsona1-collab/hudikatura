# Hudikatura HR — Fix 404s & Complete Dashboard Modules

## Summary

All sidebar navigation links (Employee Records, Attendance, Payroll, Performance, HR Cases, User Accounts, Settings, and Employee self-service pages) currently return 404 because the routes and pages haven't been created yet. This plan creates every missing HTML page and server route so all navigation works end-to-end.

## What's Missing

| Route | Role Visibility | Status |
|---|---|---|
| `/employees` | Admin, HR Officer, Manager | ❌ 404 |
| `/employees/new` | Admin, HR Officer | ❌ 404 |
| `/attendance` | Admin, HR Officer, Manager | ❌ 404 |
| `/payroll` | Admin, HR Officer | ❌ 404 |
| `/performance` | Admin, HR Officer, Manager | ❌ 404 |
| `/cases` | Admin, HR Officer | ❌ 404 |
| `/my-attendance` | Employee | ❌ 404 |
| `/my-payslips` | Employee | ❌ 404 |
| `/my-evaluation` | Employee | ❌ 404 |
| `/my-cases` | Employee | ❌ 404 |
| `/users` | Admin | ❌ 404 |
| `/settings` | Admin | ❌ 404 |

## Proposed Changes

### Server Routes

#### [MODIFY] server/index.js
- Register all new route files

#### [NEW] server/routes/employees.js
- `GET /employees` → serve employees.html
- `GET /employees/new` → serve employees.html (add mode)
- `GET /api/employees` → list all employees
- `POST /api/employees` → create employee
- `PUT /api/employees/:id` → update employee
- `DELETE /api/employees/:id` → deactivate employee

#### [NEW] server/routes/attendance.js
- `GET /attendance` → serve attendance.html
- `GET /my-attendance` → serve my-attendance.html
- `GET /api/attendance` → list attendance
- `POST /api/attendance` → log attendance
- `GET /api/attendance/leave-requests` → list leave requests
- `POST /api/attendance/leave-requests` → file leave request
- `PATCH /api/attendance/leave-requests/:id` → approve/reject

#### [NEW] server/routes/payroll.js
- `GET /payroll` → serve payroll.html
- `GET /my-payslips` → serve my-payslips.html
- `GET /api/payroll` → list payroll runs
- `POST /api/payroll/run` → generate payroll

#### [NEW] server/routes/performance.js
- `GET /performance` → serve performance.html
- `GET /my-evaluation` → serve my-evaluation.html
- `GET /api/performance` → list evaluations

#### [NEW] server/routes/cases.js
- `GET /cases` → serve cases.html
- `GET /my-cases` → serve my-cases.html
- `GET /api/cases` → list cases
- `POST /api/cases` → file case

#### [NEW] server/routes/admin.js
- `GET /users` → serve users.html
- `GET /settings` → serve settings.html
- `GET /api/users` → list users
- `GET /api/settings` → get settings

### Frontend Pages

#### [NEW] public/employees.html
Full employee records page with table, filters, add/edit modal

#### [NEW] public/attendance.html
Admin/HR attendance log page with daily summary cards

#### [NEW] public/my-attendance.html
Employee self-service: view own attendance + file leave request

#### [NEW] public/payroll.html
Admin/HR payroll runs list and generation

#### [NEW] public/my-payslips.html
Employee payslip viewer

#### [NEW] public/performance.html
Admin/HR/Manager evaluation management

#### [NEW] public/my-evaluation.html
Employee view of their own evaluation scores

#### [NEW] public/cases.html
Admin/HR HR Case management

#### [NEW] public/my-cases.html
Employee: file complaint + view own cases

#### [NEW] public/users.html
Admin: user account management

#### [NEW] public/settings.html
Admin: system settings (payroll settings)

## Verification Plan

1. Start server with `npm run dev`
2. Log in as each role (Admin, HR Officer, Manager, Employee)
3. Click every sidebar link — none should return 404
4. Verify role-based visibility (Employee links hide for Admin, etc.)
