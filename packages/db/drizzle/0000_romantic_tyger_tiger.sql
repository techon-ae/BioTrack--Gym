CREATE TYPE "public"."alert_frequency" AS ENUM('DAILY', 'WEEKLY', 'MONTHLY', 'NONE');--> statement-breakpoint
CREATE TYPE "public"."alert_status" AS ENUM('PENDING', 'SENT', 'FAILED');--> statement-breakpoint
CREATE TYPE "public"."alert_type" AS ENUM('LATE', 'EARLY_LEAVE', 'ABSENCE');--> statement-breakpoint
CREATE TYPE "public"."assign_target" AS ENUM('DEPARTMENT', 'GROUP', 'EMPLOYEE');--> statement-breakpoint
CREATE TYPE "public"."connection_mode" AS ENUM('PULL', 'PUSH');--> statement-breakpoint
CREATE TYPE "public"."day_status" AS ENUM('PRESENT', 'ABSENT', 'HALF_DAY', 'LEAVE', 'HOLIDAY', 'WEEKEND', 'INCOMPLETE');--> statement-breakpoint
CREATE TYPE "public"."delivery_status" AS ENUM('PENDING', 'SENT', 'FAILED');--> statement-breakpoint
CREATE TYPE "public"."device_role" AS ENUM('REGISTRATION', 'ATTENDANCE');--> statement-breakpoint
CREATE TYPE "public"."employee_status" AS ENUM('ACTIVE', 'INACTIVE', 'TERMINATED');--> statement-breakpoint
CREATE TYPE "public"."message_kind" AS ENUM('PRIVATE', 'PUBLIC');--> statement-breakpoint
CREATE TYPE "public"."missing_checkout_result" AS ENUM('INCOMPLETE', 'ABSENT');--> statement-breakpoint
CREATE TYPE "public"."organization_status" AS ENUM('TRIAL', 'ACTIVE', 'SUSPENDED', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "public"."overtime_mode" AS ENUM('DISABLED', 'APPROVAL', 'AUTO');--> statement-breakpoint
CREATE TYPE "public"."period_type" AS ENUM('WEEKLY', 'DAILY');--> statement-breakpoint
CREATE TYPE "public"."punch_source" AS ENUM('DEVICE_PULL', 'DEVICE_PUSH', 'MANUAL');--> statement-breakpoint
CREATE TYPE "public"."punch_state" AS ENUM('CHECK_IN', 'CHECK_OUT', 'BREAK_OUT', 'BREAK_IN', 'OT_IN', 'OT_OUT', 'UNKNOWN');--> statement-breakpoint
CREATE TYPE "public"."request_action" AS ENUM('CREATED', 'AUTO_APPROVED', 'APPROVED', 'REJECTED', 'REVOKED');--> statement-breakpoint
CREATE TYPE "public"."request_status" AS ENUM('PENDING', 'APPROVED', 'REJECTED', 'REVOKED');--> statement-breakpoint
CREATE TYPE "public"."request_type" AS ENUM('MANUAL_LOG', 'LEAVE', 'OVERTIME', 'TRAINING');--> statement-breakpoint
CREATE TYPE "public"."role" AS ENUM('COMPANY_ADMIN', 'HR_ADMIN', 'BRANCH_ADMIN', 'MANAGER', 'EMPLOYEE');--> statement-breakpoint
CREATE TYPE "public"."rule_scope" AS ENUM('GLOBAL', 'DEPARTMENT', 'GROUP');--> statement-breakpoint
CREATE TYPE "public"."verify_mode" AS ENUM('FINGERPRINT', 'FACE', 'CARD', 'PASSWORD', 'OTHER');--> statement-breakpoint
CREATE TABLE "branches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"name" varchar(150) NOT NULL,
	"timezone" varchar(64) NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "departments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"name" varchar(150) NOT NULL,
	"hod_employee_id" uuid,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "designation_branches" (
	"designation_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"organization_id" uuid NOT NULL,
	CONSTRAINT "designation_branches_designation_id_branch_id_pk" PRIMARY KEY("designation_id","branch_id")
);
--> statement-breakpoint
CREATE TABLE "designation_departments" (
	"designation_id" uuid NOT NULL,
	"department_id" uuid NOT NULL,
	"organization_id" uuid NOT NULL,
	CONSTRAINT "designation_departments_designation_id_department_id_pk" PRIMARY KEY("designation_id","department_id")
);
--> statement-breakpoint
CREATE TABLE "designations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"name" varchar(150) NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "organizations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(200) NOT NULL,
	"slug" varchar(63) NOT NULL,
	"status" "organization_status" DEFAULT 'TRIAL' NOT NULL,
	"default_timezone" varchar(64) NOT NULL,
	"plan_code" varchar(50),
	"max_branches" integer,
	"max_employees" integer,
	"max_devices" integer,
	"trial_ends_at" timestamp with time zone,
	"suspended_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"created_by_super_admin_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "organizations_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "employee_group_members" (
	"employee_group_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"organization_id" uuid NOT NULL,
	CONSTRAINT "employee_group_members_employee_group_id_employee_id_pk" PRIMARY KEY("employee_group_id","employee_id")
);
--> statement-breakpoint
CREATE TABLE "employee_groups" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"name" varchar(150) NOT NULL,
	"description" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "employees" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"employee_code" varchar(50) NOT NULL,
	"device_pin" varchar(20) NOT NULL,
	"first_name" varchar(100) NOT NULL,
	"last_name" varchar(100),
	"email" varchar(200),
	"phone" varchar(40),
	"branch_id" uuid NOT NULL,
	"department_id" uuid NOT NULL,
	"designation_id" uuid,
	"join_date" date,
	"end_date" date,
	"status" "employee_status" DEFAULT 'ACTIVE' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"organization_id" uuid,
	"user_id" uuid,
	"super_admin_id" uuid,
	"action" varchar(100) NOT NULL,
	"entity" varchar(100) NOT NULL,
	"entity_id" varchar(64),
	"details" jsonb,
	"ip_address" varchar(45),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "password_reset_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"token_hash" varchar(255) NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "password_reset_tokens_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "super_admins" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(150) NOT NULL,
	"email" varchar(200) NOT NULL,
	"password_hash" varchar(255) NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"failed_login_count" integer DEFAULT 0 NOT NULL,
	"locked_until" timestamp with time zone,
	"last_login_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "super_admins_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid,
	"user_id" uuid,
	"super_admin_id" uuid,
	"token_hash" varchar(255) NOT NULL,
	"remember_me" boolean DEFAULT false NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"ip_address" varchar(45),
	"user_agent" varchar(255),
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sessions_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"username" varchar(100) NOT NULL,
	"password_hash" varchar(255) NOT NULL,
	"email" varchar(200),
	"role" "role" NOT NULL,
	"employee_id" uuid,
	"branch_id" uuid,
	"is_active" boolean DEFAULT true NOT NULL,
	"failed_login_count" integer DEFAULT 0 NOT NULL,
	"locked_until" timestamp with time zone,
	"password_changed_at" timestamp with time zone,
	"last_login_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "devices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"name" varchar(150) NOT NULL,
	"serial_number" varchar(100) NOT NULL,
	"secret_hash" varchar(255),
	"secret_rotated_at" timestamp with time zone,
	"ip_address" varchar(45),
	"port" integer DEFAULT 4370 NOT NULL,
	"connection_mode" "connection_mode" DEFAULT 'PUSH' NOT NULL,
	"roles" "device_role"[] DEFAULT '{}'::device_role[],
	"firmware_version" varchar(50),
	"last_seen_at" timestamp with time zone,
	"last_sync_at" timestamp with time zone,
	"last_sync_error" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "message_deliveries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"message_id" uuid NOT NULL,
	"device_id" uuid NOT NULL,
	"status" "delivery_status" DEFAULT 'PENDING' NOT NULL,
	"sent_at" timestamp with time zone,
	"error" text
);
--> statement-breakpoint
CREATE TABLE "message_targets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"message_id" uuid NOT NULL,
	"branch_id" uuid,
	"department_id" uuid,
	"designation_id" uuid,
	"employee_id" uuid
);
--> statement-breakpoint
CREATE TABLE "messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"kind" "message_kind" NOT NULL,
	"content" text NOT NULL,
	"starts_at" timestamp with time zone DEFAULT now() NOT NULL,
	"duration_minutes" integer NOT NULL,
	"created_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "break_times" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"name" varchar(100) NOT NULL,
	"start_time" time(0) NOT NULL,
	"end_time" time(0) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "schedule_assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"shift_id" uuid NOT NULL,
	"target_type" "assign_target" NOT NULL,
	"department_id" uuid,
	"employee_group_id" uuid,
	"employee_id" uuid,
	"start_date" date NOT NULL,
	"end_date" date,
	"created_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "shift_period_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"shift_id" uuid NOT NULL,
	"period_type" "period_type" NOT NULL,
	"week_no" smallint,
	"weekday" smallint
);
--> statement-breakpoint
CREATE TABLE "shifts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"name" varchar(150) NOT NULL,
	"time_table_id" uuid NOT NULL,
	"period_type" "period_type" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "time_table_breaks" (
	"time_table_id" uuid NOT NULL,
	"break_time_id" uuid NOT NULL,
	"organization_id" uuid NOT NULL,
	CONSTRAINT "time_table_breaks_time_table_id_break_time_id_pk" PRIMARY KEY("time_table_id","break_time_id")
);
--> statement-breakpoint
CREATE TABLE "time_tables" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"name" varchar(100) NOT NULL,
	"start_time" time(0) NOT NULL,
	"end_time" time(0) NOT NULL,
	"crosses_midnight" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "alert_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"rule_set_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"alert_type" "alert_type" NOT NULL,
	"period_start" date NOT NULL,
	"period_end" date NOT NULL,
	"count_found" integer NOT NULL,
	"limit_value" integer NOT NULL,
	"recipient_emails" text[] DEFAULT '{}'::text[],
	"status" "alert_status" DEFAULT 'PENDING' NOT NULL,
	"sent_at" timestamp with time zone,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "holidays" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"rule_set_id" uuid NOT NULL,
	"name" varchar(150) NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rule_set_departments" (
	"rule_set_id" uuid NOT NULL,
	"department_id" uuid NOT NULL,
	"organization_id" uuid NOT NULL,
	"scope" "rule_scope" DEFAULT 'DEPARTMENT' NOT NULL,
	CONSTRAINT "rule_set_departments_rule_set_id_department_id_pk" PRIMARY KEY("rule_set_id","department_id")
);
--> statement-breakpoint
CREATE TABLE "rule_sets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"scope" "rule_scope" NOT NULL,
	"name" varchar(150) NOT NULL,
	"employee_group_id" uuid,
	"weekend_days" integer[] DEFAULT '{}'::integer[],
	"weekend_color" varchar(20),
	"overtime_mode" "overtime_mode" DEFAULT 'DISABLED' NOT NULL,
	"compensate_enabled" boolean DEFAULT false NOT NULL,
	"weekend_ot_enabled" boolean DEFAULT false NOT NULL,
	"weekend_ot_min_minutes" integer,
	"weekend_ot_max_minutes" integer,
	"holiday_ot_enabled" boolean DEFAULT false NOT NULL,
	"holiday_ot_min_minutes" integer,
	"holiday_ot_max_minutes" integer,
	"weekly_ot_enabled" boolean DEFAULT false NOT NULL,
	"weekly_ot_min_minutes" integer,
	"weekly_ot_max_minutes" integer,
	"late_half_day_from_min" integer,
	"late_full_day_from_min" integer,
	"early_half_day_from_min" integer,
	"early_full_day_from_min" integer,
	"missing_checkout_result" "missing_checkout_result" DEFAULT 'INCOMPLETE' NOT NULL,
	"alert_late_limit" integer,
	"alert_early_leave_limit" integer,
	"alert_absence_limit" integer,
	"alert_frequency" "alert_frequency" DEFAULT 'NONE' NOT NULL,
	"alert_weekday" smallint,
	"alert_month_day" smallint,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "daily_attendances" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"work_date" date NOT NULL,
	"branch_id" uuid NOT NULL,
	"department_id" uuid NOT NULL,
	"shift_id" uuid,
	"rule_set_id" uuid,
	"status" "day_status" NOT NULL,
	"first_in_at" timestamp with time zone,
	"last_out_at" timestamp with time zone,
	"worked_minutes" integer DEFAULT 0 NOT NULL,
	"break_minutes" integer DEFAULT 0 NOT NULL,
	"late_minutes" integer DEFAULT 0 NOT NULL,
	"early_leave_minutes" integer DEFAULT 0 NOT NULL,
	"overtime_minutes" integer DEFAULT 0 NOT NULL,
	"leave_request_id" uuid,
	"calculated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "punches" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"organization_id" uuid NOT NULL,
	"device_id" uuid,
	"employee_id" uuid,
	"device_pin" varchar(20),
	"punched_at" timestamp with time zone NOT NULL,
	"punch_state" "punch_state" DEFAULT 'UNKNOWN' NOT NULL,
	"verify_mode" "verify_mode",
	"source" "punch_source" NOT NULL,
	"request_id" uuid,
	"raw_payload" jsonb,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "request_histories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"request_id" uuid NOT NULL,
	"action" "request_action" NOT NULL,
	"by_user_id" uuid,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"type" "request_type" NOT NULL,
	"status" "request_status" DEFAULT 'PENDING' NOT NULL,
	"start_at" timestamp with time zone,
	"end_at" timestamp with time zone,
	"punch_time" timestamp with time zone,
	"punch_state" "punch_state",
	"reason" text,
	"auto_approved" boolean DEFAULT false NOT NULL,
	"created_by_user_id" uuid,
	"decided_by_user_id" uuid,
	"decided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "branches" ADD CONSTRAINT "branches_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "departments" ADD CONSTRAINT "departments_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "departments" ADD CONSTRAINT "departments_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "departments" ADD CONSTRAINT "departments_hod_employee_id_employees_id_fk" FOREIGN KEY ("hod_employee_id") REFERENCES "public"."employees"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "designation_branches" ADD CONSTRAINT "designation_branches_designation_id_designations_id_fk" FOREIGN KEY ("designation_id") REFERENCES "public"."designations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "designation_branches" ADD CONSTRAINT "designation_branches_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "designation_branches" ADD CONSTRAINT "designation_branches_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "designation_departments" ADD CONSTRAINT "designation_departments_designation_id_designations_id_fk" FOREIGN KEY ("designation_id") REFERENCES "public"."designations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "designation_departments" ADD CONSTRAINT "designation_departments_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "designation_departments" ADD CONSTRAINT "designation_departments_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "designations" ADD CONSTRAINT "designations_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organizations" ADD CONSTRAINT "organizations_created_by_super_admin_id_super_admins_id_fk" FOREIGN KEY ("created_by_super_admin_id") REFERENCES "public"."super_admins"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employee_group_members" ADD CONSTRAINT "employee_group_members_employee_group_id_employee_groups_id_fk" FOREIGN KEY ("employee_group_id") REFERENCES "public"."employee_groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employee_group_members" ADD CONSTRAINT "employee_group_members_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employee_group_members" ADD CONSTRAINT "employee_group_members_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employee_groups" ADD CONSTRAINT "employee_groups_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employees" ADD CONSTRAINT "employees_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employees" ADD CONSTRAINT "employees_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employees" ADD CONSTRAINT "employees_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employees" ADD CONSTRAINT "employees_designation_id_designations_id_fk" FOREIGN KEY ("designation_id") REFERENCES "public"."designations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_super_admin_id_super_admins_id_fk" FOREIGN KEY ("super_admin_id") REFERENCES "public"."super_admins"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "password_reset_tokens" ADD CONSTRAINT "password_reset_tokens_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "password_reset_tokens" ADD CONSTRAINT "password_reset_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_super_admin_id_super_admins_id_fk" FOREIGN KEY ("super_admin_id") REFERENCES "public"."super_admins"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "devices" ADD CONSTRAINT "devices_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "devices" ADD CONSTRAINT "devices_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "message_deliveries" ADD CONSTRAINT "message_deliveries_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "message_deliveries" ADD CONSTRAINT "message_deliveries_message_id_messages_id_fk" FOREIGN KEY ("message_id") REFERENCES "public"."messages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "message_deliveries" ADD CONSTRAINT "message_deliveries_device_id_devices_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."devices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "message_targets" ADD CONSTRAINT "message_targets_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "message_targets" ADD CONSTRAINT "message_targets_message_id_messages_id_fk" FOREIGN KEY ("message_id") REFERENCES "public"."messages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "message_targets" ADD CONSTRAINT "message_targets_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "message_targets" ADD CONSTRAINT "message_targets_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "message_targets" ADD CONSTRAINT "message_targets_designation_id_designations_id_fk" FOREIGN KEY ("designation_id") REFERENCES "public"."designations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "message_targets" ADD CONSTRAINT "message_targets_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "break_times" ADD CONSTRAINT "break_times_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedule_assignments" ADD CONSTRAINT "schedule_assignments_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedule_assignments" ADD CONSTRAINT "schedule_assignments_shift_id_shifts_id_fk" FOREIGN KEY ("shift_id") REFERENCES "public"."shifts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedule_assignments" ADD CONSTRAINT "schedule_assignments_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedule_assignments" ADD CONSTRAINT "schedule_assignments_employee_group_id_employee_groups_id_fk" FOREIGN KEY ("employee_group_id") REFERENCES "public"."employee_groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedule_assignments" ADD CONSTRAINT "schedule_assignments_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedule_assignments" ADD CONSTRAINT "schedule_assignments_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shift_period_items" ADD CONSTRAINT "shift_period_items_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shift_period_items" ADD CONSTRAINT "shift_period_items_shift_id_shifts_id_fk" FOREIGN KEY ("shift_id") REFERENCES "public"."shifts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shifts" ADD CONSTRAINT "shifts_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shifts" ADD CONSTRAINT "shifts_time_table_id_time_tables_id_fk" FOREIGN KEY ("time_table_id") REFERENCES "public"."time_tables"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "time_table_breaks" ADD CONSTRAINT "time_table_breaks_time_table_id_time_tables_id_fk" FOREIGN KEY ("time_table_id") REFERENCES "public"."time_tables"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "time_table_breaks" ADD CONSTRAINT "time_table_breaks_break_time_id_break_times_id_fk" FOREIGN KEY ("break_time_id") REFERENCES "public"."break_times"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "time_table_breaks" ADD CONSTRAINT "time_table_breaks_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "time_tables" ADD CONSTRAINT "time_tables_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alert_logs" ADD CONSTRAINT "alert_logs_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alert_logs" ADD CONSTRAINT "alert_logs_rule_set_id_rule_sets_id_fk" FOREIGN KEY ("rule_set_id") REFERENCES "public"."rule_sets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alert_logs" ADD CONSTRAINT "alert_logs_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "holidays" ADD CONSTRAINT "holidays_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "holidays" ADD CONSTRAINT "holidays_rule_set_id_rule_sets_id_fk" FOREIGN KEY ("rule_set_id") REFERENCES "public"."rule_sets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rule_set_departments" ADD CONSTRAINT "rule_set_departments_rule_set_id_rule_sets_id_fk" FOREIGN KEY ("rule_set_id") REFERENCES "public"."rule_sets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rule_set_departments" ADD CONSTRAINT "rule_set_departments_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rule_set_departments" ADD CONSTRAINT "rule_set_departments_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rule_sets" ADD CONSTRAINT "rule_sets_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rule_sets" ADD CONSTRAINT "rule_sets_employee_group_id_employee_groups_id_fk" FOREIGN KEY ("employee_group_id") REFERENCES "public"."employee_groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "daily_attendances" ADD CONSTRAINT "daily_attendances_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "daily_attendances" ADD CONSTRAINT "daily_attendances_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "daily_attendances" ADD CONSTRAINT "daily_attendances_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "daily_attendances" ADD CONSTRAINT "daily_attendances_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "daily_attendances" ADD CONSTRAINT "daily_attendances_shift_id_shifts_id_fk" FOREIGN KEY ("shift_id") REFERENCES "public"."shifts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "daily_attendances" ADD CONSTRAINT "daily_attendances_rule_set_id_rule_sets_id_fk" FOREIGN KEY ("rule_set_id") REFERENCES "public"."rule_sets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "daily_attendances" ADD CONSTRAINT "daily_attendances_leave_request_id_requests_id_fk" FOREIGN KEY ("leave_request_id") REFERENCES "public"."requests"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "punches" ADD CONSTRAINT "punches_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "punches" ADD CONSTRAINT "punches_device_id_devices_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."devices"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "punches" ADD CONSTRAINT "punches_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "punches" ADD CONSTRAINT "punches_request_id_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."requests"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "request_histories" ADD CONSTRAINT "request_histories_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "request_histories" ADD CONSTRAINT "request_histories_request_id_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."requests"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "request_histories" ADD CONSTRAINT "request_histories_by_user_id_users_id_fk" FOREIGN KEY ("by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "requests" ADD CONSTRAINT "requests_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "requests" ADD CONSTRAINT "requests_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "requests" ADD CONSTRAINT "requests_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "requests" ADD CONSTRAINT "requests_decided_by_user_id_users_id_fk" FOREIGN KEY ("decided_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "branches_org_name_idx" ON "branches" USING btree ("organization_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "departments_branch_name_idx" ON "departments" USING btree ("branch_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "designations_org_name_idx" ON "designations" USING btree ("organization_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "employee_groups_org_name_idx" ON "employee_groups" USING btree ("organization_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "employees_org_code_idx" ON "employees" USING btree ("organization_id","employee_code");--> statement-breakpoint
CREATE UNIQUE INDEX "employees_org_pin_idx" ON "employees" USING btree ("organization_id","device_pin");--> statement-breakpoint
CREATE UNIQUE INDEX "users_org_username_idx" ON "users" USING btree ("organization_id","username");--> statement-breakpoint
CREATE UNIQUE INDEX "users_org_email_idx" ON "users" USING btree ("organization_id","email");--> statement-breakpoint
CREATE UNIQUE INDEX "devices_org_name_idx" ON "devices" USING btree ("organization_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "devices_serial_number_idx" ON "devices" USING btree ("serial_number");--> statement-breakpoint
CREATE UNIQUE INDEX "message_deliveries_msg_device_idx" ON "message_deliveries" USING btree ("message_id","device_id");--> statement-breakpoint
CREATE UNIQUE INDEX "break_times_org_name_idx" ON "break_times" USING btree ("organization_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "shifts_org_name_idx" ON "shifts" USING btree ("organization_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "time_tables_org_name_idx" ON "time_tables" USING btree ("organization_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "alert_logs_dedup_idx" ON "alert_logs" USING btree ("rule_set_id","employee_id","alert_type","period_start","period_end");--> statement-breakpoint
CREATE UNIQUE INDEX "rule_set_departments_dept_idx" ON "rule_set_departments" USING btree ("department_id");--> statement-breakpoint
CREATE UNIQUE INDEX "rule_sets_org_name_idx" ON "rule_sets" USING btree ("organization_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "daily_attendances_emp_date_idx" ON "daily_attendances" USING btree ("employee_id","work_date");--> statement-breakpoint
CREATE UNIQUE INDEX "punches_device_pin_time_idx" ON "punches" USING btree ("device_id","device_pin","punched_at");--> statement-breakpoint
CREATE UNIQUE INDEX "punches_request_id_idx" ON "punches" USING btree ("request_id");
--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS btree_gist;
--> statement-breakpoint
ALTER TABLE "requests" ADD CONSTRAINT "no_overlapping_leaves" EXCLUDE USING gist (employee_id WITH =, tstzrange(start_at, end_at, '[]') WITH &&) WHERE (type = 'LEAVE' AND status IN ('PENDING', 'APPROVED') AND start_at IS NOT NULL AND end_at IS NOT NULL);
--> statement-breakpoint
CREATE OR REPLACE FUNCTION check_request_approver() RETURNS TRIGGER AS $$
DECLARE
  decider_emp_id uuid;
BEGIN
  IF NEW.decided_by_user_id IS NOT NULL THEN
    SELECT employee_id INTO decider_emp_id FROM users WHERE id = NEW.decided_by_user_id;
    IF decider_emp_id IS NOT NULL AND decider_emp_id = NEW.employee_id THEN
      RAISE EXCEPTION 'Approver cannot approve or reject their own request.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
DROP TRIGGER IF EXISTS trg_check_request_approver ON requests;
--> statement-breakpoint
CREATE TRIGGER trg_check_request_approver BEFORE UPDATE OR INSERT ON requests FOR EACH ROW EXECUTE FUNCTION check_request_approver();
--> statement-breakpoint
ALTER TABLE "branches" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "branches" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "tenant_isolation_branches" ON "branches" AS PERMISSIVE FOR ALL TO PUBLIC USING (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid) WITH CHECK (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid);
--> statement-breakpoint
ALTER TABLE "departments" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "departments" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "tenant_isolation_departments" ON "departments" AS PERMISSIVE FOR ALL TO PUBLIC USING (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid) WITH CHECK (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid);
--> statement-breakpoint
ALTER TABLE "designations" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "designations" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "tenant_isolation_designations" ON "designations" AS PERMISSIVE FOR ALL TO PUBLIC USING (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid) WITH CHECK (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid);
--> statement-breakpoint
ALTER TABLE "designation_departments" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "designation_departments" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "tenant_isolation_designation_departments" ON "designation_departments" AS PERMISSIVE FOR ALL TO PUBLIC USING (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid) WITH CHECK (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid);
--> statement-breakpoint
ALTER TABLE "designation_branches" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "designation_branches" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "tenant_isolation_designation_branches" ON "designation_branches" AS PERMISSIVE FOR ALL TO PUBLIC USING (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid) WITH CHECK (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid);
--> statement-breakpoint
ALTER TABLE "employees" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "employees" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "tenant_isolation_employees" ON "employees" AS PERMISSIVE FOR ALL TO PUBLIC USING (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid) WITH CHECK (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid);
--> statement-breakpoint
ALTER TABLE "employee_groups" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "employee_groups" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "tenant_isolation_employee_groups" ON "employee_groups" AS PERMISSIVE FOR ALL TO PUBLIC USING (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid) WITH CHECK (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid);
--> statement-breakpoint
ALTER TABLE "employee_group_members" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "employee_group_members" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "tenant_isolation_employee_group_members" ON "employee_group_members" AS PERMISSIVE FOR ALL TO PUBLIC USING (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid) WITH CHECK (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid);
--> statement-breakpoint
ALTER TABLE "users" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "users" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "tenant_isolation_users" ON "users" AS PERMISSIVE FOR ALL TO PUBLIC USING (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid) WITH CHECK (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid);
--> statement-breakpoint
ALTER TABLE "sessions" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "sessions" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "tenant_isolation_sessions" ON "sessions" AS PERMISSIVE FOR ALL TO PUBLIC USING (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid) WITH CHECK (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid);
--> statement-breakpoint
ALTER TABLE "password_reset_tokens" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "password_reset_tokens" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "tenant_isolation_password_reset_tokens" ON "password_reset_tokens" AS PERMISSIVE FOR ALL TO PUBLIC USING (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid) WITH CHECK (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid);
--> statement-breakpoint
ALTER TABLE "audit_logs" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "audit_logs" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "tenant_isolation_audit_logs" ON "audit_logs" AS PERMISSIVE FOR ALL TO PUBLIC USING (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid) WITH CHECK (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid);
--> statement-breakpoint
ALTER TABLE "devices" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "devices" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "tenant_isolation_devices" ON "devices" AS PERMISSIVE FOR ALL TO PUBLIC USING (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid) WITH CHECK (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid);
--> statement-breakpoint
ALTER TABLE "messages" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "messages" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "tenant_isolation_messages" ON "messages" AS PERMISSIVE FOR ALL TO PUBLIC USING (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid) WITH CHECK (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid);
--> statement-breakpoint
ALTER TABLE "message_targets" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "message_targets" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "tenant_isolation_message_targets" ON "message_targets" AS PERMISSIVE FOR ALL TO PUBLIC USING (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid) WITH CHECK (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid);
--> statement-breakpoint
ALTER TABLE "message_deliveries" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "message_deliveries" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "tenant_isolation_message_deliveries" ON "message_deliveries" AS PERMISSIVE FOR ALL TO PUBLIC USING (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid) WITH CHECK (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid);
--> statement-breakpoint
ALTER TABLE "break_times" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "break_times" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "tenant_isolation_break_times" ON "break_times" AS PERMISSIVE FOR ALL TO PUBLIC USING (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid) WITH CHECK (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid);
--> statement-breakpoint
ALTER TABLE "time_tables" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "time_tables" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "tenant_isolation_time_tables" ON "time_tables" AS PERMISSIVE FOR ALL TO PUBLIC USING (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid) WITH CHECK (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid);
--> statement-breakpoint
ALTER TABLE "time_table_breaks" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "time_table_breaks" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "tenant_isolation_time_table_breaks" ON "time_table_breaks" AS PERMISSIVE FOR ALL TO PUBLIC USING (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid) WITH CHECK (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid);
--> statement-breakpoint
ALTER TABLE "shifts" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "shifts" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "tenant_isolation_shifts" ON "shifts" AS PERMISSIVE FOR ALL TO PUBLIC USING (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid) WITH CHECK (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid);
--> statement-breakpoint
ALTER TABLE "shift_period_items" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "shift_period_items" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "tenant_isolation_shift_period_items" ON "shift_period_items" AS PERMISSIVE FOR ALL TO PUBLIC USING (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid) WITH CHECK (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid);
--> statement-breakpoint
ALTER TABLE "schedule_assignments" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "schedule_assignments" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "tenant_isolation_schedule_assignments" ON "schedule_assignments" AS PERMISSIVE FOR ALL TO PUBLIC USING (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid) WITH CHECK (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid);
--> statement-breakpoint
ALTER TABLE "rule_sets" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "rule_sets" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "tenant_isolation_rule_sets" ON "rule_sets" AS PERMISSIVE FOR ALL TO PUBLIC USING (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid) WITH CHECK (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid);
--> statement-breakpoint
ALTER TABLE "rule_set_departments" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "rule_set_departments" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "tenant_isolation_rule_set_departments" ON "rule_set_departments" AS PERMISSIVE FOR ALL TO PUBLIC USING (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid) WITH CHECK (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid);
--> statement-breakpoint
ALTER TABLE "holidays" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "holidays" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "tenant_isolation_holidays" ON "holidays" AS PERMISSIVE FOR ALL TO PUBLIC USING (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid) WITH CHECK (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid);
--> statement-breakpoint
ALTER TABLE "alert_logs" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "alert_logs" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "tenant_isolation_alert_logs" ON "alert_logs" AS PERMISSIVE FOR ALL TO PUBLIC USING (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid) WITH CHECK (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid);
--> statement-breakpoint
ALTER TABLE "punches" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "punches" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "tenant_isolation_punches" ON "punches" AS PERMISSIVE FOR ALL TO PUBLIC USING (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid) WITH CHECK (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid);
--> statement-breakpoint
ALTER TABLE "daily_attendances" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "daily_attendances" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "tenant_isolation_daily_attendances" ON "daily_attendances" AS PERMISSIVE FOR ALL TO PUBLIC USING (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid) WITH CHECK (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid);
--> statement-breakpoint
ALTER TABLE "requests" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "requests" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "tenant_isolation_requests" ON "requests" AS PERMISSIVE FOR ALL TO PUBLIC USING (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid) WITH CHECK (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid);
--> statement-breakpoint
ALTER TABLE "request_histories" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "request_histories" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "tenant_isolation_request_histories" ON "request_histories" AS PERMISSIVE FOR ALL TO PUBLIC USING (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid) WITH CHECK (NULLIF(current_setting('app.organization_id', true), '') IS NULL OR organization_id = current_setting('app.organization_id', true)::uuid);