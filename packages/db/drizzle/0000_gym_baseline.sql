CREATE TYPE "public"."access_scope" AS ENUM('ALL', 'BRANCHES', 'DEPARTMENTS', 'GROUPS', 'OWN_TEAM', 'SELF');--> statement-breakpoint
CREATE TYPE "public"."connection_mode" AS ENUM('PULL', 'PUSH');--> statement-breakpoint
CREATE TYPE "public"."device_role" AS ENUM('REGISTRATION', 'ATTENDANCE');--> statement-breakpoint
CREATE TYPE "public"."member_status" AS ENUM('ACTIVE', 'INACTIVE', 'TERMINATED');--> statement-breakpoint
CREATE TYPE "public"."organization_status" AS ENUM('TRIAL', 'ACTIVE', 'SUSPENDED', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "public"."punch_source" AS ENUM('DEVICE_PULL', 'DEVICE_PUSH', 'MANUAL', 'WEB');--> statement-breakpoint
CREATE TYPE "public"."punch_state" AS ENUM('CHECK_IN', 'CHECK_OUT', 'BREAK_OUT', 'BREAK_IN', 'OT_IN', 'OT_OUT', 'UNKNOWN');--> statement-breakpoint
CREATE TYPE "public"."role" AS ENUM('COMPANY_ADMIN', 'HR_ADMIN', 'BRANCH_ADMIN', 'MANAGER', 'EMPLOYEE');--> statement-breakpoint
CREATE TYPE "public"."verify_mode" AS ENUM('FINGERPRINT', 'FACE', 'CARD', 'PASSWORD', 'OTHER');--> statement-breakpoint
CREATE TYPE "public"."discount_scope" AS ENUM('ALL', 'SUBSCRIPTION', 'PRODUCT');--> statement-breakpoint
CREATE TYPE "public"."discount_type" AS ENUM('PERCENT', 'AMOUNT');--> statement-breakpoint
CREATE TYPE "public"."duration_unit" AS ENUM('DAY', 'WEEK', 'MONTH', 'YEAR');--> statement-breakpoint
CREATE TYPE "public"."invoice_kind" AS ENUM('SALE', 'PURCHASE', 'OPENING_STOCK');--> statement-breakpoint
CREATE TYPE "public"."invoice_status" AS ENUM('DRAFT', 'POSTED', 'VOID');--> statement-breakpoint
CREATE TYPE "public"."payment_method_kind" AS ENUM('CASH', 'CARD', 'BANK_TRANSFER', 'ONLINE', 'CHEQUE', 'OTHER');--> statement-breakpoint
CREATE TYPE "public"."stock_movement_kind" AS ENUM('OPENING', 'PURCHASE', 'SALE', 'ADJUSTMENT', 'VOID');--> statement-breakpoint
CREATE TYPE "public"."subscription_event" AS ENUM('CREATED', 'STOPPED', 'ACTIVATED', 'RENEWED', 'CANCELLED', 'EXPIRED');--> statement-breakpoint
CREATE TYPE "public"."subscription_status" AS ENUM('PENDING', 'ACTIVE', 'STOPPED', 'EXPIRED', 'CANCELLED');--> statement-breakpoint
CREATE SEQUENCE "public"."device_user_cmd_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;--> statement-breakpoint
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
	"hod_member_id" uuid,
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
CREATE TABLE "organization_logos" (
	"organization_id" uuid PRIMARY KEY NOT NULL,
	"content_type" varchar(20) NOT NULL,
	"data" "bytea" NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "organizations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(200) NOT NULL,
	"slug" varchar(63) NOT NULL,
	"status" "organization_status" DEFAULT 'TRIAL' NOT NULL,
	"default_timezone" varchar(64) NOT NULL,
	"address" varchar(300),
	"city" varchar(100),
	"country" varchar(100),
	"phone" varchar(30),
	"contact_email" varchar(200),
	"website" varchar(200),
	"plan_code" varchar(50),
	"max_branches" integer,
	"max_members" integer,
	"max_devices" integer,
	"trial_ends_at" timestamp with time zone,
	"suspended_at" timestamp with time zone,
	"valid_until" date,
	"price" numeric(10, 2),
	"currency" varchar(3) DEFAULT 'AED' NOT NULL,
	"suspended_for_expiry" boolean DEFAULT false NOT NULL,
	"expiry_warned_early_for" date,
	"expiry_warned_late_for" date,
	"expiry_handled_for" date,
	"cancelled_at" timestamp with time zone,
	"created_by_super_admin_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "organizations_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "member_group_members" (
	"member_group_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"organization_id" uuid NOT NULL,
	CONSTRAINT "member_group_members_member_group_id_member_id_pk" PRIMARY KEY("member_group_id","member_id")
);
--> statement-breakpoint
CREATE TABLE "member_groups" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"name" varchar(150) NOT NULL,
	"description" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "member_photos" (
	"member_id" uuid PRIMARY KEY NOT NULL,
	"organization_id" uuid NOT NULL,
	"content_type" varchar(30) NOT NULL,
	"data" "bytea" NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"member_code" varchar(50) NOT NULL,
	"device_pin" varchar(20) NOT NULL,
	"first_name" varchar(100) NOT NULL,
	"last_name" varchar(100),
	"email" varchar(200),
	"phone" varchar(40),
	"mobile" varchar(40),
	"gender" varchar(10),
	"birth_date" date,
	"passport_no" varchar(50),
	"card_no" varchar(10),
	"device_privilege" varchar(10) DEFAULT 'USER' NOT NULL,
	"branch_id" uuid NOT NULL,
	"department_id" uuid NOT NULL,
	"designation_id" uuid,
	"join_date" date,
	"end_date" date,
	"status" "member_status" DEFAULT 'ACTIVE' NOT NULL,
	"national_id" varchar(50),
	"nationality" varchar(60),
	"address" text,
	"city" varchar(100),
	"emergency_contact_name" varchar(100),
	"emergency_contact_phone" varchar(40),
	"blood_group" varchar(3),
	"height_cm" numeric(5, 1),
	"weight_kg" numeric(5, 1),
	"medical_notes" text,
	"notes" text,
	"referred_by_member_id" uuid,
	"whatsapp_opt_in" boolean DEFAULT true NOT NULL,
	"preferred_language" varchar(2) DEFAULT 'en' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "members_pin_format_chk" CHECK ("members"."device_pin" ~ '^[A-Za-z0-9]{1,20}$'),
	CONSTRAINT "members_gender_chk" CHECK ("members"."gender" IS NULL OR "members"."gender" IN ('MALE', 'FEMALE', 'OTHER')),
	CONSTRAINT "members_card_no_chk" CHECK ("members"."card_no" IS NULL OR "members"."card_no" ~ '^[0-9]{1,10}$'),
	CONSTRAINT "members_blood_group_chk" CHECK ("members"."blood_group" IS NULL OR "members"."blood_group" IN ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')),
	CONSTRAINT "members_language_chk" CHECK ("members"."preferred_language" IN ('en', 'ar')),
	CONSTRAINT "members_body_chk" CHECK (("members"."height_cm" IS NULL OR "members"."height_cm" BETWEEN 50 AND 260) AND ("members"."weight_kg" IS NULL OR "members"."weight_kg" BETWEEN 10 AND 400)),
	CONSTRAINT "members_device_privilege_chk" CHECK ("members"."device_privilege" IN ('USER', 'ADMIN'))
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
CREATE TABLE "custom_roles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"name" varchar(60) NOT NULL,
	"description" varchar(200),
	"permissions" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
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
	"token_version" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "super_admins_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "role_permissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"role" "role" NOT NULL,
	"can_manage_structure" boolean DEFAULT false NOT NULL,
	"can_manage_workforce" boolean DEFAULT false NOT NULL,
	"can_manage_devices" boolean DEFAULT false NOT NULL,
	"can_manage_shifts" boolean DEFAULT false NOT NULL,
	"can_approve_requests" boolean DEFAULT false NOT NULL,
	"can_export_reports" boolean DEFAULT false NOT NULL,
	"can_view_punches" boolean DEFAULT false NOT NULL,
	"permissions" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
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
CREATE TABLE "user_access_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"branch_id" uuid,
	"department_id" uuid,
	"member_group_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_access_items_one_target_chk" CHECK (num_nonnulls("user_access_items"."branch_id", "user_access_items"."department_id", "user_access_items"."member_group_id") = 1)
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"username" varchar(100) NOT NULL,
	"password_hash" varchar(255) NOT NULL,
	"email" varchar(200),
	"role" "role" NOT NULL,
	"member_id" uuid,
	"branch_id" uuid,
	"custom_role_id" uuid,
	"access_scope" "access_scope",
	"time_format" varchar(3) DEFAULT '12h' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"failed_login_count" integer DEFAULT 0 NOT NULL,
	"locked_until" timestamp with time zone,
	"password_changed_at" timestamp with time zone,
	"totp_secret" text,
	"totp_enabled_at" timestamp with time zone,
	"totp_last_step" integer,
	"totp_recovery_hashes" jsonb,
	"last_login_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "device_removals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"pin" varchar(20) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"done_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "device_users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"device_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"pin" varchar(20) NOT NULL,
	"previous_pin" varchar(20),
	"name" varchar(100) NOT NULL,
	"wanted" varchar(10) NOT NULL,
	"state" varchar(12) DEFAULT 'PENDING' NOT NULL,
	"command_seq" bigint DEFAULT nextval('device_user_cmd_seq') NOT NULL,
	"attempts" smallint DEFAULT 0 NOT NULL,
	"lease_until" timestamp with time zone,
	"not_before" timestamp with time zone DEFAULT now() NOT NULL,
	"last_error" text,
	"done_at" timestamp with time zone,
	"photo_sent_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "device_users_wanted_chk" CHECK ("device_users"."wanted" IN ('PRESENT', 'ABSENT')),
	CONSTRAINT "device_users_state_chk" CHECK ("device_users"."state" IN ('PENDING', 'SENT', 'DONE', 'FAILED', 'UNSUPPORTED'))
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
	"protocol" varchar(30) DEFAULT 'GENERIC_JSON' NOT NULL,
	"roles" "device_role"[] DEFAULT '{}'::device_role[],
	"firmware_version" varchar(50),
	"last_seen_at" timestamp with time zone,
	"last_sync_at" timestamp with time zone,
	"last_sync_error" text,
	"pull_lease_until" timestamp with time zone,
	"device_password" varchar(255),
	"sync_users" boolean DEFAULT false NOT NULL,
	"import_users" boolean DEFAULT true NOT NULL,
	"live_link_at" timestamp with time zone,
	"is_active" boolean DEFAULT true NOT NULL,
	"removed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "punches" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"organization_id" uuid NOT NULL,
	"device_id" uuid,
	"member_id" uuid,
	"device_pin" varchar(20),
	"punched_at" timestamp with time zone NOT NULL,
	"punch_state" "punch_state" DEFAULT 'UNKNOWN' NOT NULL,
	"verify_mode" "verify_mode",
	"source" "punch_source" NOT NULL,
	"raw_payload" jsonb,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "punches_source_shape_chk" CHECK (("punches"."source" IN ('DEVICE_PULL', 'DEVICE_PUSH') AND "punches"."device_id" IS NOT NULL AND
          "punches"."device_pin" IS NOT NULL) OR
        ("punches"."source" = 'MANUAL' AND "punches"."member_id" IS NOT NULL AND "punches"."device_id" IS NULL))
);
--> statement-breakpoint
CREATE TABLE "report_schedules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"name" varchar(80) NOT NULL,
	"report_kind" varchar(40) NOT NULL,
	"format" varchar(4) NOT NULL,
	"frequency" varchar(10) NOT NULL,
	"weekday" smallint,
	"month_day" smallint,
	"send_time" varchar(5) NOT NULL,
	"period" varchar(16) NOT NULL,
	"branch_id" uuid,
	"department_id" uuid,
	"group_id" uuid,
	"hidden_columns" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"destination" varchar(5) NOT NULL,
	"emails" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"host" varchar(253),
	"port" integer,
	"username" varchar(100),
	"password_encrypted" text,
	"directory" varchar(300),
	"ftp_secure" boolean DEFAULT true NOT NULL,
	"host_fingerprint" varchar(100),
	"is_active" boolean DEFAULT true NOT NULL,
	"last_run_on" date,
	"last_run_at" timestamp with time zone,
	"last_status" varchar(6),
	"last_error" text,
	"attempts" smallint DEFAULT 0 NOT NULL,
	"retry_after" timestamp with time zone,
	"created_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "report_schedules_timing_chk" CHECK (("report_schedules"."frequency" <> 'WEEKLY' OR "report_schedules"."weekday" BETWEEN 0 AND 6) AND ("report_schedules"."frequency" <> 'MONTHLY' OR "report_schedules"."month_day" BETWEEN 1 AND 31)),
	CONSTRAINT "report_schedules_target_chk" CHECK ("report_schedules"."destination" = 'EMAIL' OR ("report_schedules"."host" IS NOT NULL AND "report_schedules"."port" BETWEEN 1 AND 65535 AND "report_schedules"."username" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "access_timezones" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"name" varchar(100) NOT NULL,
	"device_tz_no" integer NOT NULL,
	"windows" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "access_timezones_slot_chk" CHECK ("access_timezones"."device_tz_no" BETWEEN 2 AND 50)
);
--> statement-breakpoint
CREATE TABLE "discounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"name" varchar(100) NOT NULL,
	"code" varchar(40),
	"type" "discount_type" NOT NULL,
	"value" numeric(12, 2) NOT NULL,
	"applies_to" "discount_scope" DEFAULT 'ALL' NOT NULL,
	"valid_from" date,
	"valid_until" date,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "discounts_value_chk" CHECK ("discounts"."value" > 0 AND ("discounts"."type" <> 'PERCENT' OR "discounts"."value" <= 100)),
	CONSTRAINT "discounts_dates_chk" CHECK ("discounts"."valid_from" IS NULL OR "discounts"."valid_until" IS NULL OR "discounts"."valid_until" >= "discounts"."valid_from")
);
--> statement-breakpoint
CREATE TABLE "doors" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"device_id" uuid,
	"name" varchar(100) NOT NULL,
	"door_no" integer DEFAULT 1 NOT NULL,
	"access_timezone_id" uuid,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "doors_door_no_chk" CHECK ("doors"."door_no" BETWEEN 1 AND 8)
);
--> statement-breakpoint
CREATE TABLE "member_subscription_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"subscription_id" uuid NOT NULL,
	"event" "subscription_event" NOT NULL,
	"event_date" date NOT NULL,
	"old_end_date" date,
	"new_end_date" date,
	"reason" varchar(300),
	"user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "member_subscriptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"plan_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"plan_name" varchar(120) NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"status" "subscription_status" DEFAULT 'ACTIVE' NOT NULL,
	"visit_limit" integer,
	"visits_used" integer DEFAULT 0 NOT NULL,
	"price" numeric(12, 2) NOT NULL,
	"discount_id" uuid,
	"discount_amount" numeric(12, 2) DEFAULT '0' NOT NULL,
	"total_amount" numeric(12, 2) NOT NULL,
	"stopped_on" date,
	"stop_days_used" integer DEFAULT 0 NOT NULL,
	"max_stop_days" integer DEFAULT 0 NOT NULL,
	"renewed_from_id" uuid,
	"notes" text,
	"created_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "member_subscriptions_dates_chk" CHECK ("member_subscriptions"."end_date" >= "member_subscriptions"."start_date"),
	CONSTRAINT "member_subscriptions_amounts_chk" CHECK ("member_subscriptions"."price" >= 0 AND "member_subscriptions"."discount_amount" >= 0 AND "member_subscriptions"."total_amount" >= 0 AND "member_subscriptions"."discount_amount" <= "member_subscriptions"."price"),
	CONSTRAINT "member_subscriptions_visits_chk" CHECK ("member_subscriptions"."visits_used" >= 0 AND ("member_subscriptions"."visit_limit" IS NULL OR "member_subscriptions"."visit_limit" > 0)),
	CONSTRAINT "member_subscriptions_stop_chk" CHECK ("member_subscriptions"."stop_days_used" >= 0 AND "member_subscriptions"."max_stop_days" >= 0),
	CONSTRAINT "member_subscriptions_stopped_chk" CHECK (("member_subscriptions"."status" = 'STOPPED') = ("member_subscriptions"."stopped_on" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "payment_methods" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"name" varchar(60) NOT NULL,
	"kind" "payment_method_kind" NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "subscription_categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"name" varchar(100) NOT NULL,
	"description" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "subscription_plan_doors" (
	"plan_id" uuid NOT NULL,
	"door_id" uuid NOT NULL,
	"organization_id" uuid NOT NULL,
	CONSTRAINT "subscription_plan_doors_plan_id_door_id_pk" PRIMARY KEY("plan_id","door_id")
);
--> statement-breakpoint
CREATE TABLE "subscription_plans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"category_id" uuid,
	"branch_id" uuid,
	"name" varchar(120) NOT NULL,
	"description" text,
	"duration_value" integer NOT NULL,
	"duration_unit" "duration_unit" NOT NULL,
	"price" numeric(12, 2) NOT NULL,
	"visit_limit" integer,
	"max_stop_days" integer DEFAULT 0 NOT NULL,
	"access_timezone_id" uuid,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "subscription_plans_duration_chk" CHECK ("subscription_plans"."duration_value" > 0),
	CONSTRAINT "subscription_plans_price_chk" CHECK ("subscription_plans"."price" >= 0),
	CONSTRAINT "subscription_plans_visit_limit_chk" CHECK ("subscription_plans"."visit_limit" IS NULL OR "subscription_plans"."visit_limit" > 0),
	CONSTRAINT "subscription_plans_stop_days_chk" CHECK ("subscription_plans"."max_stop_days" >= 0)
);
--> statement-breakpoint
CREATE TABLE "invoice_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"invoice_id" uuid NOT NULL,
	"line_no" integer NOT NULL,
	"product_id" uuid,
	"description" varchar(200) NOT NULL,
	"quantity" numeric(12, 3) NOT NULL,
	"unit_price" numeric(12, 2) NOT NULL,
	"discount_amount" numeric(12, 2) DEFAULT '0' NOT NULL,
	"tax_rate" numeric(5, 2) DEFAULT '0' NOT NULL,
	"tax_amount" numeric(12, 2) DEFAULT '0' NOT NULL,
	"line_total" numeric(12, 2) NOT NULL,
	CONSTRAINT "invoice_lines_quantity_chk" CHECK ("invoice_lines"."quantity" > 0),
	CONSTRAINT "invoice_lines_amounts_chk" CHECK ("invoice_lines"."unit_price" >= 0 AND "invoice_lines"."discount_amount" >= 0 AND "invoice_lines"."tax_amount" >= 0 AND "invoice_lines"."line_total" >= 0)
);
--> statement-breakpoint
CREATE TABLE "invoices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"kind" "invoice_kind" NOT NULL,
	"number" varchar(40) NOT NULL,
	"status" "invoice_status" DEFAULT 'DRAFT' NOT NULL,
	"invoice_date" date NOT NULL,
	"member_id" uuid,
	"supplier_id" uuid,
	"supplier_ref" varchar(60),
	"subtotal" numeric(12, 2) DEFAULT '0' NOT NULL,
	"discount_id" uuid,
	"discount_amount" numeric(12, 2) DEFAULT '0' NOT NULL,
	"tax_amount" numeric(12, 2) DEFAULT '0' NOT NULL,
	"total" numeric(12, 2) DEFAULT '0' NOT NULL,
	"notes" text,
	"created_by_user_id" uuid,
	"posted_at" timestamp with time zone,
	"voided_at" timestamp with time zone,
	"void_reason" varchar(300),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "invoices_party_chk" CHECK (
      ("invoices"."kind" = 'SALE' AND "invoices"."supplier_id" IS NULL)
      OR ("invoices"."kind" = 'PURCHASE' AND "invoices"."member_id" IS NULL AND "invoices"."supplier_id" IS NOT NULL)
      OR ("invoices"."kind" = 'OPENING_STOCK' AND "invoices"."member_id" IS NULL AND "invoices"."supplier_id" IS NULL)),
	CONSTRAINT "invoices_amounts_chk" CHECK ("invoices"."subtotal" >= 0 AND "invoices"."discount_amount" >= 0 AND "invoices"."tax_amount" >= 0 AND "invoices"."total" >= 0),
	CONSTRAINT "invoices_void_chk" CHECK (("invoices"."status" = 'VOID') = ("invoices"."voided_at" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"member_id" uuid,
	"subscription_id" uuid,
	"invoice_id" uuid,
	"payment_method_id" uuid NOT NULL,
	"amount" numeric(12, 2) NOT NULL,
	"paid_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reference" varchar(100),
	"notes" varchar(300),
	"received_by_user_id" uuid,
	"voided_at" timestamp with time zone,
	"void_reason" varchar(300),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payments_amount_chk" CHECK ("payments"."amount" > 0),
	CONSTRAINT "payments_target_chk" CHECK ("payments"."subscription_id" IS NULL OR "payments"."invoice_id" IS NULL),
	CONSTRAINT "payments_void_chk" CHECK ("payments"."voided_at" IS NULL OR "payments"."void_reason" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "product_categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"name" varchar(100) NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "products" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"category_id" uuid,
	"sku" varchar(50) NOT NULL,
	"barcode" varchar(64),
	"name" varchar(150) NOT NULL,
	"unit" varchar(20) DEFAULT 'pcs' NOT NULL,
	"sale_price" numeric(12, 2) NOT NULL,
	"cost_price" numeric(12, 2) DEFAULT '0' NOT NULL,
	"tax_rate" numeric(5, 2) DEFAULT '0' NOT NULL,
	"track_stock" boolean DEFAULT true NOT NULL,
	"reorder_level" numeric(12, 3),
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "products_prices_chk" CHECK ("products"."sale_price" >= 0 AND "products"."cost_price" >= 0),
	CONSTRAINT "products_tax_rate_chk" CHECK ("products"."tax_rate" >= 0 AND "products"."tax_rate" <= 100)
);
--> statement-breakpoint
CREATE TABLE "stock_movements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"kind" "stock_movement_kind" NOT NULL,
	"quantity" numeric(12, 3) NOT NULL,
	"unit_cost" numeric(12, 2),
	"invoice_line_id" uuid,
	"moved_at" timestamp with time zone DEFAULT now() NOT NULL,
	"notes" varchar(300),
	"user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stock_movements_quantity_chk" CHECK ("stock_movements"."quantity" <> 0),
	CONSTRAINT "stock_movements_line_chk" CHECK ("stock_movements"."kind" = 'ADJUSTMENT' OR "stock_movements"."invoice_line_id" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "suppliers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"name" varchar(150) NOT NULL,
	"contact_name" varchar(100),
	"phone" varchar(40),
	"email" varchar(200),
	"address" text,
	"tax_number" varchar(50),
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "gym_settings" (
	"organization_id" uuid PRIMARY KEY NOT NULL,
	"currency" varchar(3),
	"tax_rate" numeric(5, 2) DEFAULT '0' NOT NULL,
	"tax_number" varchar(50),
	"prices_include_tax" boolean DEFAULT true NOT NULL,
	"invoice_prefix" varchar(10) DEFAULT 'INV-' NOT NULL,
	"purchase_prefix" varchar(10) DEFAULT 'PUR-' NOT NULL,
	"receipt_footer" text,
	"expiry_warning_days" integer DEFAULT 7 NOT NULL,
	"grace_days" integer DEFAULT 0 NOT NULL,
	"allow_stop" boolean DEFAULT true NOT NULL,
	"default_language" varchar(2) DEFAULT 'en' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "gym_settings_tax_rate_chk" CHECK ("gym_settings"."tax_rate" >= 0 AND "gym_settings"."tax_rate" <= 100),
	CONSTRAINT "gym_settings_days_chk" CHECK ("gym_settings"."expiry_warning_days" BETWEEN 0 AND 90 AND "gym_settings"."grace_days" BETWEEN 0 AND 30),
	CONSTRAINT "gym_settings_language_chk" CHECK ("gym_settings"."default_language" IN ('en', 'ar'))
);
--> statement-breakpoint
CREATE TABLE "whatsapp_settings" (
	"organization_id" uuid PRIMARY KEY NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	"provider" varchar(20) DEFAULT 'META_CLOUD' NOT NULL,
	"phone_number_id" varchar(40),
	"business_account_id" varchar(40),
	"sender_number" varchar(20),
	"access_token_sealed" text,
	"templates" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"remind_days_before" integer DEFAULT 3 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "whatsapp_settings_provider_chk" CHECK ("whatsapp_settings"."provider" IN ('META_CLOUD')),
	CONSTRAINT "whatsapp_settings_remind_chk" CHECK ("whatsapp_settings"."remind_days_before" BETWEEN 0 AND 30)
);
--> statement-breakpoint
ALTER TABLE "branches" ADD CONSTRAINT "branches_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "departments" ADD CONSTRAINT "departments_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "departments" ADD CONSTRAINT "departments_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "departments" ADD CONSTRAINT "departments_hod_member_id_members_id_fk" FOREIGN KEY ("hod_member_id") REFERENCES "public"."members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "designation_branches" ADD CONSTRAINT "designation_branches_designation_id_designations_id_fk" FOREIGN KEY ("designation_id") REFERENCES "public"."designations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "designation_branches" ADD CONSTRAINT "designation_branches_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "designation_branches" ADD CONSTRAINT "designation_branches_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "designation_departments" ADD CONSTRAINT "designation_departments_designation_id_designations_id_fk" FOREIGN KEY ("designation_id") REFERENCES "public"."designations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "designation_departments" ADD CONSTRAINT "designation_departments_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "designation_departments" ADD CONSTRAINT "designation_departments_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "designations" ADD CONSTRAINT "designations_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_logos" ADD CONSTRAINT "organization_logos_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organizations" ADD CONSTRAINT "organizations_created_by_super_admin_id_super_admins_id_fk" FOREIGN KEY ("created_by_super_admin_id") REFERENCES "public"."super_admins"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_group_members" ADD CONSTRAINT "member_group_members_member_group_id_member_groups_id_fk" FOREIGN KEY ("member_group_id") REFERENCES "public"."member_groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_group_members" ADD CONSTRAINT "member_group_members_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_group_members" ADD CONSTRAINT "member_group_members_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_groups" ADD CONSTRAINT "member_groups_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_photos" ADD CONSTRAINT "member_photos_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_photos" ADD CONSTRAINT "member_photos_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "members" ADD CONSTRAINT "members_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "members" ADD CONSTRAINT "members_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "members" ADD CONSTRAINT "members_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "members" ADD CONSTRAINT "members_designation_id_designations_id_fk" FOREIGN KEY ("designation_id") REFERENCES "public"."designations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "members" ADD CONSTRAINT "members_referred_by_member_id_members_id_fk" FOREIGN KEY ("referred_by_member_id") REFERENCES "public"."members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_super_admin_id_super_admins_id_fk" FOREIGN KEY ("super_admin_id") REFERENCES "public"."super_admins"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "custom_roles" ADD CONSTRAINT "custom_roles_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "password_reset_tokens" ADD CONSTRAINT "password_reset_tokens_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "password_reset_tokens" ADD CONSTRAINT "password_reset_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_super_admin_id_super_admins_id_fk" FOREIGN KEY ("super_admin_id") REFERENCES "public"."super_admins"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_access_items" ADD CONSTRAINT "user_access_items_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_access_items" ADD CONSTRAINT "user_access_items_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_access_items" ADD CONSTRAINT "user_access_items_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_access_items" ADD CONSTRAINT "user_access_items_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_access_items" ADD CONSTRAINT "user_access_items_member_group_id_member_groups_id_fk" FOREIGN KEY ("member_group_id") REFERENCES "public"."member_groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_custom_role_id_custom_roles_id_fk" FOREIGN KEY ("custom_role_id") REFERENCES "public"."custom_roles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "device_removals" ADD CONSTRAINT "device_removals_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "device_removals" ADD CONSTRAINT "device_removals_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "device_users" ADD CONSTRAINT "device_users_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "device_users" ADD CONSTRAINT "device_users_device_id_devices_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."devices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "device_users" ADD CONSTRAINT "device_users_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "devices" ADD CONSTRAINT "devices_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "devices" ADD CONSTRAINT "devices_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "punches" ADD CONSTRAINT "punches_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "punches" ADD CONSTRAINT "punches_device_id_devices_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."devices"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "punches" ADD CONSTRAINT "punches_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_schedules" ADD CONSTRAINT "report_schedules_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_schedules" ADD CONSTRAINT "report_schedules_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_schedules" ADD CONSTRAINT "report_schedules_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_schedules" ADD CONSTRAINT "report_schedules_group_id_member_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."member_groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_schedules" ADD CONSTRAINT "report_schedules_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "access_timezones" ADD CONSTRAINT "access_timezones_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "discounts" ADD CONSTRAINT "discounts_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "doors" ADD CONSTRAINT "doors_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "doors" ADD CONSTRAINT "doors_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "doors" ADD CONSTRAINT "doors_device_id_devices_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."devices"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "doors" ADD CONSTRAINT "doors_access_timezone_id_access_timezones_id_fk" FOREIGN KEY ("access_timezone_id") REFERENCES "public"."access_timezones"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_subscription_events" ADD CONSTRAINT "member_subscription_events_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_subscription_events" ADD CONSTRAINT "member_subscription_events_subscription_id_member_subscriptions_id_fk" FOREIGN KEY ("subscription_id") REFERENCES "public"."member_subscriptions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_subscription_events" ADD CONSTRAINT "member_subscription_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_subscriptions" ADD CONSTRAINT "member_subscriptions_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_subscriptions" ADD CONSTRAINT "member_subscriptions_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_subscriptions" ADD CONSTRAINT "member_subscriptions_plan_id_subscription_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."subscription_plans"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_subscriptions" ADD CONSTRAINT "member_subscriptions_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_subscriptions" ADD CONSTRAINT "member_subscriptions_discount_id_discounts_id_fk" FOREIGN KEY ("discount_id") REFERENCES "public"."discounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_subscriptions" ADD CONSTRAINT "member_subscriptions_renewed_from_id_member_subscriptions_id_fk" FOREIGN KEY ("renewed_from_id") REFERENCES "public"."member_subscriptions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_subscriptions" ADD CONSTRAINT "member_subscriptions_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_methods" ADD CONSTRAINT "payment_methods_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subscription_categories" ADD CONSTRAINT "subscription_categories_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subscription_plan_doors" ADD CONSTRAINT "subscription_plan_doors_plan_id_subscription_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."subscription_plans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subscription_plan_doors" ADD CONSTRAINT "subscription_plan_doors_door_id_doors_id_fk" FOREIGN KEY ("door_id") REFERENCES "public"."doors"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subscription_plan_doors" ADD CONSTRAINT "subscription_plan_doors_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subscription_plans" ADD CONSTRAINT "subscription_plans_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subscription_plans" ADD CONSTRAINT "subscription_plans_category_id_subscription_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."subscription_categories"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subscription_plans" ADD CONSTRAINT "subscription_plans_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subscription_plans" ADD CONSTRAINT "subscription_plans_access_timezone_id_access_timezones_id_fk" FOREIGN KEY ("access_timezone_id") REFERENCES "public"."access_timezones"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_lines" ADD CONSTRAINT "invoice_lines_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_lines" ADD CONSTRAINT "invoice_lines_invoice_id_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_lines" ADD CONSTRAINT "invoice_lines_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_supplier_id_suppliers_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "public"."suppliers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_discount_id_discounts_id_fk" FOREIGN KEY ("discount_id") REFERENCES "public"."discounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_subscription_id_member_subscriptions_id_fk" FOREIGN KEY ("subscription_id") REFERENCES "public"."member_subscriptions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_invoice_id_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoices"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_payment_method_id_payment_methods_id_fk" FOREIGN KEY ("payment_method_id") REFERENCES "public"."payment_methods"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_received_by_user_id_users_id_fk" FOREIGN KEY ("received_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_categories" ADD CONSTRAINT "product_categories_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_category_id_product_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."product_categories"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_invoice_line_id_invoice_lines_id_fk" FOREIGN KEY ("invoice_line_id") REFERENCES "public"."invoice_lines"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "suppliers" ADD CONSTRAINT "suppliers_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gym_settings" ADD CONSTRAINT "gym_settings_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "whatsapp_settings" ADD CONSTRAINT "whatsapp_settings_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "branches_org_name_idx" ON "branches" USING btree ("organization_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "departments_branch_name_idx" ON "departments" USING btree ("branch_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "designations_org_name_idx" ON "designations" USING btree ("organization_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "member_groups_org_name_idx" ON "member_groups" USING btree ("organization_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "members_org_code_idx" ON "members" USING btree ("organization_id","member_code");--> statement-breakpoint
CREATE UNIQUE INDEX "members_org_pin_idx" ON "members" USING btree ("organization_id","device_pin") WHERE "members"."status" != 'TERMINATED';--> statement-breakpoint
CREATE INDEX "audit_logs_org_created_idx" ON "audit_logs" USING btree ("organization_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "custom_roles_org_name_idx" ON "custom_roles" USING btree ("organization_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "role_permissions_org_role_idx" ON "role_permissions" USING btree ("organization_id","role");--> statement-breakpoint
CREATE INDEX "user_access_items_user_idx" ON "user_access_items" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "user_access_items_branch_idx" ON "user_access_items" USING btree ("user_id","branch_id");--> statement-breakpoint
CREATE UNIQUE INDEX "user_access_items_department_idx" ON "user_access_items" USING btree ("user_id","department_id");--> statement-breakpoint
CREATE UNIQUE INDEX "user_access_items_group_idx" ON "user_access_items" USING btree ("user_id","member_group_id");--> statement-breakpoint
CREATE UNIQUE INDEX "users_org_username_idx" ON "users" USING btree ("organization_id","username");--> statement-breakpoint
CREATE UNIQUE INDEX "users_org_email_idx" ON "users" USING btree ("organization_id","email");--> statement-breakpoint
CREATE INDEX "users_custom_role_idx" ON "users" USING btree ("custom_role_id");--> statement-breakpoint
CREATE UNIQUE INDEX "device_removals_branch_pin_idx" ON "device_removals" USING btree ("organization_id","branch_id","pin");--> statement-breakpoint
CREATE UNIQUE INDEX "device_users_device_member_idx" ON "device_users" USING btree ("device_id","member_id");--> statement-breakpoint
CREATE UNIQUE INDEX "device_users_command_seq_idx" ON "device_users" USING btree ("command_seq");--> statement-breakpoint
CREATE INDEX "device_users_device_state_idx" ON "device_users" USING btree ("device_id","state");--> statement-breakpoint
CREATE INDEX "device_users_member_idx" ON "device_users" USING btree ("member_id");--> statement-breakpoint
CREATE UNIQUE INDEX "devices_org_name_active_idx" ON "devices" USING btree ("organization_id","name") WHERE "devices"."removed_at" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "devices_serial_active_idx" ON "devices" USING btree ("serial_number") WHERE "devices"."removed_at" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "punches_device_pin_time_idx" ON "punches" USING btree ("device_id","device_pin","punched_at");--> statement-breakpoint
CREATE INDEX "punches_org_pin_idx" ON "punches" USING btree ("organization_id","device_pin");--> statement-breakpoint
CREATE INDEX "punches_org_time_idx" ON "punches" USING btree ("organization_id","punched_at");--> statement-breakpoint
CREATE INDEX "punches_member_time_idx" ON "punches" USING btree ("member_id","punched_at");--> statement-breakpoint
CREATE INDEX "report_schedules_org_idx" ON "report_schedules" USING btree ("organization_id");--> statement-breakpoint
CREATE UNIQUE INDEX "access_timezones_org_name_idx" ON "access_timezones" USING btree ("organization_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "access_timezones_org_slot_idx" ON "access_timezones" USING btree ("organization_id","device_tz_no");--> statement-breakpoint
CREATE UNIQUE INDEX "discounts_org_name_idx" ON "discounts" USING btree ("organization_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "discounts_org_code_idx" ON "discounts" USING btree ("organization_id","code") WHERE "discounts"."code" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "doors_org_branch_name_idx" ON "doors" USING btree ("organization_id","branch_id","name");--> statement-breakpoint
CREATE INDEX "member_subscription_events_sub_idx" ON "member_subscription_events" USING btree ("subscription_id","created_at");--> statement-breakpoint
CREATE INDEX "member_subscriptions_org_member_idx" ON "member_subscriptions" USING btree ("organization_id","member_id");--> statement-breakpoint
CREATE INDEX "member_subscriptions_org_end_idx" ON "member_subscriptions" USING btree ("organization_id","status","end_date");--> statement-breakpoint
CREATE UNIQUE INDEX "payment_methods_org_name_idx" ON "payment_methods" USING btree ("organization_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "subscription_categories_org_name_idx" ON "subscription_categories" USING btree ("organization_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "subscription_plans_org_name_idx" ON "subscription_plans" USING btree ("organization_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "invoice_lines_invoice_no_idx" ON "invoice_lines" USING btree ("invoice_id","line_no");--> statement-breakpoint
CREATE UNIQUE INDEX "invoices_org_kind_number_idx" ON "invoices" USING btree ("organization_id","kind","number");--> statement-breakpoint
CREATE INDEX "invoices_org_date_idx" ON "invoices" USING btree ("organization_id","invoice_date");--> statement-breakpoint
CREATE INDEX "payments_org_paid_idx" ON "payments" USING btree ("organization_id","paid_at");--> statement-breakpoint
CREATE INDEX "payments_subscription_idx" ON "payments" USING btree ("subscription_id");--> statement-breakpoint
CREATE INDEX "payments_invoice_idx" ON "payments" USING btree ("invoice_id");--> statement-breakpoint
CREATE UNIQUE INDEX "product_categories_org_name_idx" ON "product_categories" USING btree ("organization_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "products_org_sku_idx" ON "products" USING btree ("organization_id","sku");--> statement-breakpoint
CREATE UNIQUE INDEX "products_org_barcode_idx" ON "products" USING btree ("organization_id","barcode") WHERE "products"."barcode" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "stock_movements_org_product_idx" ON "stock_movements" USING btree ("organization_id","product_id","branch_id");--> statement-breakpoint
CREATE UNIQUE INDEX "suppliers_org_name_idx" ON "suppliers" USING btree ("organization_id","name");