-- ============================================
-- HUDIKATURA HR — DATABASE SETUP
-- Run this entire file in MySQL Workbench or
-- phpMyAdmin to create everything at once.
-- ============================================

-- Step 1: Create the database
CREATE DATABASE IF NOT EXISTS hudikatura_hr;
USE hudikatura_hr;

-- ============================================
-- TABLE: departments
-- ============================================
CREATE TABLE IF NOT EXISTS departments (
  department_id INT AUTO_INCREMENT PRIMARY KEY,
  department_name VARCHAR(100) NOT NULL,
  manager_id VARCHAR(10) DEFAULT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- TABLE: employees
-- ============================================
CREATE TABLE IF NOT EXISTS employees (
  employee_id VARCHAR(10) PRIMARY KEY,
  first_name VARCHAR(50) NOT NULL,
  last_name VARCHAR(50) NOT NULL,
  middle_name VARCHAR(50) DEFAULT NULL,
  date_of_birth DATE NOT NULL,
  gender ENUM('Male','Female','Other') NOT NULL,
  civil_status ENUM('Single','Married','Widowed','Separated') DEFAULT 'Single',
  contact_number VARCHAR(11) NOT NULL,
  email VARCHAR(100) NOT NULL UNIQUE,
  address TEXT,
  emergency_contact_name VARCHAR(100) DEFAULT NULL,
  emergency_contact_number VARCHAR(11) DEFAULT NULL,
  department_id INT DEFAULT NULL,
  position VARCHAR(100) DEFAULT NULL,
  employment_type ENUM('Regular','Probationary','Contractual') DEFAULT 'Probationary',
  date_hired DATE NOT NULL,
  supervisor_id VARCHAR(10) DEFAULT NULL,
  base_salary DECIMAL(10,2) DEFAULT 0.00,
  sss_number VARCHAR(20) DEFAULT NULL,
  philhealth_number VARCHAR(20) DEFAULT NULL,
  pagibig_number VARCHAR(20) DEFAULT NULL,
  tin VARCHAR(20) DEFAULT NULL,
  profile_photo VARCHAR(255) DEFAULT NULL,
  status ENUM('Active','Inactive','Resigned') DEFAULT 'Active',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (department_id) REFERENCES departments(department_id) ON DELETE SET NULL
);

-- ============================================
-- TABLE: users (login accounts)
-- ============================================
CREATE TABLE IF NOT EXISTS users (
  user_id INT AUTO_INCREMENT PRIMARY KEY,
  employee_id VARCHAR(10) DEFAULT NULL,
  email VARCHAR(100) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('Admin','HR Officer','Manager','Employee') NOT NULL,
  status ENUM('Active','Inactive') DEFAULT 'Active',
  last_login DATETIME DEFAULT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (employee_id) REFERENCES employees(employee_id) ON DELETE SET NULL
);

-- ============================================
-- TABLE: employee_documents
-- ============================================
CREATE TABLE IF NOT EXISTS employee_documents (
  document_id INT AUTO_INCREMENT PRIMARY KEY,
  employee_id VARCHAR(10) NOT NULL,
  document_name VARCHAR(100) NOT NULL,
  file_path VARCHAR(255) NOT NULL,
  uploaded_by INT NOT NULL,
  uploaded_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (employee_id) REFERENCES employees(employee_id) ON DELETE CASCADE,
  FOREIGN KEY (uploaded_by) REFERENCES users(user_id)
);

-- ============================================
-- TABLE: attendance_logs
-- ============================================
CREATE TABLE IF NOT EXISTS attendance_logs (
  log_id INT AUTO_INCREMENT PRIMARY KEY,
  employee_id VARCHAR(10) NOT NULL,
  date DATE NOT NULL,
  time_in TIME DEFAULT NULL,
  time_out TIME DEFAULT NULL,
  status ENUM('Present','Late','Absent','On Leave','Holiday') NOT NULL DEFAULT 'Present',
  remarks TEXT DEFAULT NULL,
  logged_by INT DEFAULT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY unique_attendance (employee_id, date),
  FOREIGN KEY (employee_id) REFERENCES employees(employee_id) ON DELETE CASCADE,
  FOREIGN KEY (logged_by) REFERENCES users(user_id) ON DELETE SET NULL
);

-- ============================================
-- TABLE: leave_requests
-- ============================================
CREATE TABLE IF NOT EXISTS leave_requests (
  leave_id INT AUTO_INCREMENT PRIMARY KEY,
  employee_id VARCHAR(10) NOT NULL,
  leave_type ENUM('Vacation','Sick','Emergency') NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  reason TEXT,
  status ENUM('Pending','Approved','Rejected') DEFAULT 'Pending',
  reviewed_by INT DEFAULT NULL,
  reviewed_at DATETIME DEFAULT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (employee_id) REFERENCES employees(employee_id) ON DELETE CASCADE,
  FOREIGN KEY (reviewed_by) REFERENCES users(user_id) ON DELETE SET NULL
);

-- ============================================
-- TABLE: payroll_settings
-- ============================================
CREATE TABLE IF NOT EXISTS payroll_settings (
  setting_id INT AUTO_INCREMENT PRIMARY KEY,
  late_deduction_per_minute DECIMAL(8,4) DEFAULT 2.0833,
  absent_deduction_rate DECIMAL(5,4) DEFAULT 1.0000,
  pay_frequency ENUM('Monthly','Semi-Monthly') DEFAULT 'Monthly',
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- ============================================
-- TABLE: payroll_runs
-- ============================================
CREATE TABLE IF NOT EXISTS payroll_runs (
  payroll_id INT AUTO_INCREMENT PRIMARY KEY,
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  generated_by INT NOT NULL,
  generated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  status ENUM('Draft','Finalized') DEFAULT 'Draft',
  total_amount DECIMAL(12,2) DEFAULT 0.00,
  FOREIGN KEY (generated_by) REFERENCES users(user_id)
);

-- ============================================
-- TABLE: payroll_details
-- ============================================
CREATE TABLE IF NOT EXISTS payroll_details (
  detail_id INT AUTO_INCREMENT PRIMARY KEY,
  payroll_id INT NOT NULL,
  employee_id VARCHAR(10) NOT NULL,
  base_salary DECIMAL(10,2) NOT NULL,
  days_present INT DEFAULT 0,
  days_absent INT DEFAULT 0,
  late_minutes INT DEFAULT 0,
  late_deduction DECIMAL(10,2) DEFAULT 0.00,
  absent_deduction DECIMAL(10,2) DEFAULT 0.00,
  gross_pay DECIMAL(10,2) DEFAULT 0.00,
  sss_deduction DECIMAL(10,2) DEFAULT 0.00,
  philhealth_deduction DECIMAL(10,2) DEFAULT 0.00,
  pagibig_deduction DECIMAL(10,2) DEFAULT 100.00,
  withholding_tax DECIMAL(10,2) DEFAULT 0.00,
  net_pay DECIMAL(10,2) DEFAULT 0.00,
  FOREIGN KEY (payroll_id) REFERENCES payroll_runs(payroll_id) ON DELETE CASCADE,
  FOREIGN KEY (employee_id) REFERENCES employees(employee_id) ON DELETE CASCADE
);

-- ============================================
-- TABLE: evaluation_cycles
-- ============================================
CREATE TABLE IF NOT EXISTS evaluation_cycles (
  cycle_id INT AUTO_INCREMENT PRIMARY KEY,
  cycle_name VARCHAR(100) NOT NULL,
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  status ENUM('Open','Closed') DEFAULT 'Open',
  created_by INT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (created_by) REFERENCES users(user_id)
);

-- ============================================
-- TABLE: evaluations (manager evaluates employee)
-- ============================================
CREATE TABLE IF NOT EXISTS evaluations (
  evaluation_id INT AUTO_INCREMENT PRIMARY KEY,
  cycle_id INT NOT NULL,
  employee_id VARCHAR(10) NOT NULL,
  evaluator_id INT NOT NULL,
  work_quality_score TINYINT DEFAULT NULL,
  punctuality_score TINYINT DEFAULT NULL,
  teamwork_score TINYINT DEFAULT NULL,
  communication_score TINYINT DEFAULT NULL,
  initiative_score TINYINT DEFAULT NULL,
  overall_score DECIMAL(3,2) DEFAULT NULL,
  overall_rating VARCHAR(30) DEFAULT NULL,
  manager_comments TEXT DEFAULT NULL,
  recommendation VARCHAR(50) DEFAULT NULL,
  submitted_at DATETIME DEFAULT NULL,
  FOREIGN KEY (cycle_id) REFERENCES evaluation_cycles(cycle_id) ON DELETE CASCADE,
  FOREIGN KEY (employee_id) REFERENCES employees(employee_id) ON DELETE CASCADE,
  FOREIGN KEY (evaluator_id) REFERENCES users(user_id)
);

-- ============================================
-- TABLE: self_evaluations
-- ============================================
CREATE TABLE IF NOT EXISTS self_evaluations (
  self_eval_id INT AUTO_INCREMENT PRIMARY KEY,
  cycle_id INT NOT NULL,
  employee_id VARCHAR(10) NOT NULL,
  work_quality_score TINYINT DEFAULT NULL,
  punctuality_score TINYINT DEFAULT NULL,
  teamwork_score TINYINT DEFAULT NULL,
  communication_score TINYINT DEFAULT NULL,
  initiative_score TINYINT DEFAULT NULL,
  overall_score DECIMAL(3,2) DEFAULT NULL,
  submitted_at DATETIME DEFAULT NULL,
  FOREIGN KEY (cycle_id) REFERENCES evaluation_cycles(cycle_id) ON DELETE CASCADE,
  FOREIGN KEY (employee_id) REFERENCES employees(employee_id) ON DELETE CASCADE
);

-- ============================================
-- TABLE: hr_cases
-- ============================================
CREATE TABLE IF NOT EXISTS hr_cases (
  case_id VARCHAR(20) PRIMARY KEY,
  case_title VARCHAR(200) NOT NULL,
  case_type VARCHAR(50) NOT NULL,
  priority ENUM('Low','Medium','High','Urgent') DEFAULT 'Medium',
  incident_date DATE NOT NULL,
  description TEXT NOT NULL,
  employee_subject_id VARCHAR(10) NOT NULL,
  filed_by INT NOT NULL,
  department_id INT DEFAULT NULL,
  status ENUM('Draft','Filed','Under Review','For Resolution','Closed','Archived') DEFAULT 'Draft',
  resolution_type VARCHAR(50) DEFAULT NULL,
  resolution_details TEXT DEFAULT NULL,
  resolution_date DATE DEFAULT NULL,
  notified_employee TINYINT(1) DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (employee_subject_id) REFERENCES employees(employee_id),
  FOREIGN KEY (filed_by) REFERENCES users(user_id),
  FOREIGN KEY (department_id) REFERENCES departments(department_id) ON DELETE SET NULL
);

-- ============================================
-- TABLE: case_timeline
-- ============================================
CREATE TABLE IF NOT EXISTS case_timeline (
  timeline_id INT AUTO_INCREMENT PRIMARY KEY,
  case_id VARCHAR(20) NOT NULL,
  action_type VARCHAR(50) NOT NULL,
  note TEXT,
  old_status VARCHAR(30) DEFAULT NULL,
  new_status VARCHAR(30) DEFAULT NULL,
  created_by INT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (case_id) REFERENCES hr_cases(case_id) ON DELETE CASCADE,
  FOREIGN KEY (created_by) REFERENCES users(user_id)
);

-- ============================================
-- TABLE: case_attachments
-- ============================================
CREATE TABLE IF NOT EXISTS case_attachments (
  attachment_id INT AUTO_INCREMENT PRIMARY KEY,
  case_id VARCHAR(20) NOT NULL,
  file_name VARCHAR(255) NOT NULL,
  file_path VARCHAR(255) NOT NULL,
  file_size INT DEFAULT 0,
  uploaded_by INT NOT NULL,
  uploaded_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (case_id) REFERENCES hr_cases(case_id) ON DELETE CASCADE,
  FOREIGN KEY (uploaded_by) REFERENCES users(user_id)
);

-- ============================================
-- TABLE: notifications
-- ============================================
CREATE TABLE IF NOT EXISTS notifications (
  notif_id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  message TEXT NOT NULL,
  link VARCHAR(255) DEFAULT NULL,
  is_read TINYINT(1) DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
);

-- ============================================
-- SEED DATA: Insert default payroll settings
-- ============================================
INSERT INTO payroll_settings (late_deduction_per_minute, absent_deduction_rate, pay_frequency)
VALUES (2.0833, 1.0000, 'Monthly')
ON DUPLICATE KEY UPDATE setting_id = setting_id;

-- ============================================
-- SEED DATA: Sample departments
-- ============================================
INSERT INTO departments (department_name) VALUES
  ('Human Resources'),
  ('Information Technology'),
  ('Accounting & Finance'),
  ('Operations'),
  ('Marketing')
ON DUPLICATE KEY UPDATE department_name = department_name;

-- ============================================
-- SEED DATA: Sample employees
-- (Passwords for all users is: Password123!)
-- ============================================
INSERT INTO employees (employee_id, first_name, last_name, date_of_birth, gender, contact_number, email, department_id, position, employment_type, date_hired, base_salary, status)
VALUES
  ('EMP-001', 'Admin', 'User', '1990-01-01', 'Male', '09171234567', 'admin@hudikatura.com', 1, 'System Administrator', 'Regular', '2020-01-01', 50000.00, 'Active'),
  ('EMP-002', 'Maria', 'Santos', '1992-05-15', 'Female', '09181234567', 'maria.santos@hudikatura.com', 1, 'HR Officer', 'Regular', '2021-03-01', 35000.00, 'Active'),
  ('EMP-003', 'Jose', 'Reyes', '1988-08-20', 'Male', '09191234567', 'jose.reyes@hudikatura.com', 2, 'IT Manager', 'Regular', '2019-06-15', 55000.00, 'Active'),
  ('EMP-004', 'Ana', 'Cruz', '1995-11-30', 'Female', '09201234567', 'ana.cruz@hudikatura.com', 2, 'Developer', 'Probationary', '2023-09-01', 28000.00, 'Active'),
  ('EMP-005', 'Juan', 'Dela Cruz', '1991-03-25', 'Male', '09211234567', 'juan.delacruz@hudikatura.com', 3, 'Accountant', 'Regular', '2020-07-10', 32000.00, 'Active')
ON DUPLICATE KEY UPDATE employee_id = employee_id;

-- ============================================
-- SEED DATA: User accounts
-- Password for all accounts: Password123!
-- Hash: $2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi
-- ============================================
INSERT INTO users (employee_id, email, password_hash, role, status)
VALUES
  ('EMP-001', 'admin@hudikatura.com',    '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'Admin',      'Active'),
  ('EMP-002', 'maria.santos@hudikatura.com', '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'HR Officer', 'Active'),
  ('EMP-003', 'jose.reyes@hudikatura.com',   '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'Manager',    'Active'),
  ('EMP-004', 'ana.cruz@hudikatura.com',     '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'Employee',   'Active'),
  ('EMP-005', 'juan.delacruz@hudikatura.com','$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'Employee',   'Active')
ON DUPLICATE KEY UPDATE email = email;

-- Done! Your database is ready.
SELECT 'Database setup complete! You have 5 sample users. Password for all: Password123!' AS message;
