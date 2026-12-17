-- HomeCartel Attendance & OT Payroll Automation
-- PostgreSQL / Supabase Production Schema
-- Mirrors hcsystems2/HC-Payroll data model + Zoho Forms sync + HR workflow queues

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Users & RBAC
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('ADMIN', 'HR_REVIEWER')),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Company Policy
CREATE TABLE IF NOT EXISTS company_policy (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  company_name TEXT NOT NULL DEFAULT 'HomeCartel',
  standard_work_hours NUMERIC(5, 2) NOT NULL DEFAULT 8.00,
  late_grace_minutes INTEGER NOT NULL DEFAULT 10,
  ot_min_threshold_minutes INTEGER NOT NULL DEFAULT 30,
  monthly_rate_minimum_days INTEGER NOT NULL DEFAULT 1,
  daily_ot_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  daily_nd_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  daily_ndot_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  month_ot_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  month_nd_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  month_ndot_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  special_holiday_policy TEXT NOT NULL DEFAULT 'O' CHECK (special_holiday_policy IN ('O', 'N')),
  default_first_half_days NUMERIC(5, 2) NOT NULL DEFAULT 13.00,
  default_second_half_days NUMERIC(5, 2) NOT NULL DEFAULT 13.00,
  nd_start_time TEXT NOT NULL DEFAULT '22:00',
  nd_end_time TEXT NOT NULL DEFAULT '06:00',
  flag_out_sa_site BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Shifts
CREATE TABLE IF NOT EXISTS shifts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  break_minutes INTEGER NOT NULL DEFAULT 60,
  work_days JSONB NOT NULL DEFAULT '[1,2,3,4,5]',
  is_overnight BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Employees
CREATE TABLE IF NOT EXISTS employees (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_code TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  alias TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  department TEXT NOT NULL DEFAULT 'Operations',
  position TEXT NOT NULL DEFAULT 'Staff',
  shift_id UUID NOT NULL REFERENCES shifts(id),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  hire_date DATE NOT NULL DEFAULT CURRENT_DATE,
  end_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_employees_shift_id ON employees(shift_id);
CREATE INDEX IF NOT EXISTS idx_employees_email ON employees(lower(email));

-- 5. Effective-Dated Employee Salary Rates (mirrors Employee_Salary_Rate)
CREATE TABLE IF NOT EXISTS employee_salary_rates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  effective_date DATE NOT NULL,
  salary_type TEXT NOT NULL CHECK (salary_type IN ('D', 'M')),
  eemr INTEGER NOT NULL DEFAULT 313 CHECK (eemr IN (365, 360, 313, 312, 310, 261, 258)),
  salary NUMERIC(12, 2) NOT NULL CHECK (salary >= 0),
  cola NUMERIC(10, 2) NOT NULL DEFAULT 0,
  mwe BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (employee_id, effective_date)
);
CREATE INDEX IF NOT EXISTS idx_salary_rates_emp_date ON employee_salary_rates(employee_id, effective_date DESC);

-- 6. Holidays
CREATE TABLE IF NOT EXISTS holidays (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  date DATE NOT NULL UNIQUE,
  name TEXT NOT NULL,
  holiday_type TEXT NOT NULL CHECK (holiday_type IN ('SPECIAL', 'REGULAR', 'DOUBLE', 'REGULAR_SPECIAL')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 7. 44-Code Day-Type Rate Sets (mirrors Day_Type_Rate & Day_Type_Rate_Detail)
CREATE TABLE IF NOT EXISTS day_type_rate_sets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  effective_date DATE NOT NULL UNIQUE,
  label TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS day_type_rate_details (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rate_set_id UUID NOT NULL REFERENCES day_type_rate_sets(id) ON DELETE CASCADE,
  day_type_code INTEGER NOT NULL CHECK (day_type_code BETWEEN 1 AND 44),
  label TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('O', 'OT', 'ND', 'NDOT')),
  rate_value NUMERIC(8, 4) NOT NULL,
  UNIQUE (rate_set_id, day_type_code)
);
CREATE INDEX IF NOT EXISTS idx_day_type_details_set_code ON day_type_rate_details(rate_set_id, day_type_code);

-- 8. Zoho Forms Integration & Field Mapping
CREATE TABLE IF NOT EXISTS zoho_integrations (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  dc TEXT NOT NULL DEFAULT 'com',
  org_name TEXT NOT NULL DEFAULT 'homecartel',
  form_link_name TEXT NOT NULL DEFAULT 'AttendanceForm',
  report_link_name TEXT NOT NULL DEFAULT 'AttendanceForm_Report',
  client_id TEXT NOT NULL DEFAULT '',
  client_secret TEXT NOT NULL DEFAULT '',
  refresh_token TEXT NOT NULL DEFAULT '',
  access_token TEXT NOT NULL DEFAULT '',
  access_token_expires_at TIMESTAMPTZ,
  webhook_secret TEXT NOT NULL DEFAULT '',
  match_key TEXT NOT NULL DEFAULT 'EMPLOYEE_CODE' CHECK (match_key IN ('EMPLOYEE_CODE', 'EMAIL', 'FULL_NAME')),
  field_mapping JSONB NOT NULL DEFAULT '{}'::jsonb,
  last_sync_at TIMESTAMPTZ,
  last_sync_status TEXT NOT NULL DEFAULT 'NEVER',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sync_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source TEXT NOT NULL CHECK (source IN ('ZOHO_API', 'CSV', 'WEBHOOK', 'SEED')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at TIMESTAMPTZ,
  records_fetched INTEGER NOT NULL DEFAULT 0,
  records_inserted INTEGER NOT NULL DEFAULT 0,
  records_skipped INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL CHECK (status IN ('RUNNING', 'SUCCESS', 'FAILED')),
  error_log TEXT
);

-- 9. Raw Punches
CREATE TABLE IF NOT EXISTS raw_punches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  external_id TEXT NOT NULL UNIQUE,
  employee_id UUID REFERENCES employees(id) ON DELETE SET NULL,
  raw_employee_identifier TEXT NOT NULL,
  punch_date DATE NOT NULL,
  punch_time TEXT NOT NULL,
  punch_timestamp TIMESTAMPTZ NOT NULL,
  punch_type TEXT NOT NULL CHECK (punch_type IN ('IN', 'OUT')),
  site_mode TEXT NOT NULL DEFAULT 'OFFICE' CHECK (site_mode IN ('OFFICE', 'OUT_SA_SITE')),
  source TEXT NOT NULL CHECK (source IN ('ZOHO_API', 'CSV', 'WEBHOOK', 'MANUAL', 'SEED')),
  status TEXT NOT NULL DEFAULT 'OK' CHECK (status IN ('OK', 'FLAGGED', 'DUPLICATE', 'REJECTED')),
  flag_reason TEXT,
  remarks TEXT,
  raw_payload JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_raw_punches_emp_date ON raw_punches(employee_id, punch_date);
CREATE INDEX IF NOT EXISTS idx_raw_punches_date ON raw_punches(punch_date);

-- 10. Cutoff Periods (1-15 & 16-EoM)
CREATE TABLE IF NOT EXISTS cutoff_periods (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  year INTEGER NOT NULL,
  month INTEGER NOT NULL CHECK (month BETWEEN 1 AND 12),
  half TEXT NOT NULL CHECK (half IN ('FIRST_1_15', 'SECOND_16_EOM')),
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  expected_working_days NUMERIC(5, 2) NOT NULL DEFAULT 13.00,
  status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'REVIEW', 'LOCKED')),
  locked_by_id UUID REFERENCES users(id),
  locked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (year, month, half)
);

-- 11. Daily Attendance (Paired Punches + OT & Exception State)
CREATE TABLE IF NOT EXISTS daily_attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cutoff_id UUID NOT NULL REFERENCES cutoff_periods(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  shift_id UUID NOT NULL REFERENCES shifts(id),
  time_in TEXT,
  time_out TEXT,
  site_mode TEXT NOT NULL DEFAULT 'OFFICE' CHECK (site_mode IN ('OFFICE', 'OUT_SA_SITE')),
  is_rest_day BOOLEAN NOT NULL DEFAULT FALSE,
  holiday_type TEXT CHECK (holiday_type IN ('SPECIAL', 'REGULAR', 'DOUBLE', 'REGULAR_SPECIAL')),
  present_hours NUMERIC(6, 4) NOT NULL DEFAULT 0,
  absent_hours NUMERIC(6, 4) NOT NULL DEFAULT 0,
  tardiness_minutes INTEGER NOT NULL DEFAULT 0,
  tardiness_hours NUMERIC(6, 4) NOT NULL DEFAULT 0,
  undertime_minutes INTEGER NOT NULL DEFAULT 0,
  undertime_hours NUMERIC(6, 4) NOT NULL DEFAULT 0,
  detected_ot_hours NUMERIC(6, 4) NOT NULL DEFAULT 0,
  approved_ot_hours NUMERIC(6, 4) NOT NULL DEFAULT 0,
  ot_status TEXT NOT NULL DEFAULT 'NONE' CHECK (ot_status IN ('NONE', 'PENDING', 'APPROVED', 'ADJUSTED', 'REJECTED')),
  ot_note TEXT,
  nd_hours NUMERIC(6, 4) NOT NULL DEFAULT 0,
  ndot_hours NUMERIC(6, 4) NOT NULL DEFAULT 0,
  leave_status TEXT NOT NULL DEFAULT 'NONE' CHECK (leave_status IN ('NONE', 'PAID_VL', 'PAID_SL', 'PAID_OB', 'UNPAID_ABSENT')),
  exception_type TEXT NOT NULL DEFAULT 'NONE' CHECK (exception_type IN ('NONE', 'MISSING_IN', 'MISSING_OUT', 'DUPLICATE_PUNCH', 'SITE_FLAG', 'UNEXCUSED_ABSENCE')),
  exception_resolved BOOLEAN NOT NULL DEFAULT TRUE,
  resolution_note TEXT,
  manual_override BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (cutoff_id, employee_id, date)
);
CREATE INDEX IF NOT EXISTS idx_daily_attendance_cutoff ON daily_attendance(cutoff_id);
CREATE INDEX IF NOT EXISTS idx_daily_attendance_emp ON daily_attendance(employee_id, date);

-- 12. Audit Logs
CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id),
  user_name TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  details JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC);

-- Enable RLS (Supabase security best practice; app server uses service-role/direct DB connection)
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE company_policy ENABLE ROW LEVEL SECURITY;
ALTER TABLE shifts ENABLE ROW LEVEL SECURITY;
ALTER TABLE employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE employee_salary_rates ENABLE ROW LEVEL SECURITY;
ALTER TABLE holidays ENABLE ROW LEVEL SECURITY;
ALTER TABLE day_type_rate_sets ENABLE ROW LEVEL SECURITY;
ALTER TABLE day_type_rate_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE zoho_integrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE sync_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE raw_punches ENABLE ROW LEVEL SECURITY;
ALTER TABLE cutoff_periods ENABLE ROW LEVEL SECURITY;
ALTER TABLE daily_attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
