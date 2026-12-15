CREATE TABLE "whatsapp_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"kind" varchar(20) NOT NULL,
	"member_id" uuid,
	"subscription_id" uuid,
	"to_number" varchar(20) NOT NULL,
	"status" varchar(10) NOT NULL,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "whatsapp_messages_kind_chk" CHECK ("whatsapp_messages"."kind" IN ('REMINDER', 'BALANCE', 'RENEWAL', 'DAILY_REPORT')),
	CONSTRAINT "whatsapp_messages_status_chk" CHECK ("whatsapp_messages"."status" IN ('PENDING', 'SENT', 'FAILED'))
);
--> statement-breakpoint
ALTER TABLE "whatsapp_settings" DROP CONSTRAINT "whatsapp_settings_provider_chk";--> statement-breakpoint
ALTER TABLE "whatsapp_settings" ALTER COLUMN "provider" SET DEFAULT 'HTTP';--> statement-breakpoint
ALTER TABLE "members" ADD COLUMN "reference_no" varchar(50);--> statement-breakpoint
ALTER TABLE "gym_settings" ADD COLUMN "staff_edit_days" integer;--> statement-breakpoint
ALTER TABLE "gym_settings" ADD COLUMN "auto_member_code" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "gym_settings" ADD COLUMN "member_code_prefix" varchar(10) DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "gym_settings" ADD COLUMN "auto_card_no" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "gym_settings" ADD COLUMN "require_mobile" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "gym_settings" ADD COLUMN "unique_mobile" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "gym_settings" ADD COLUMN "require_reference_no" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "gym_settings" ADD COLUMN "unique_reference_no" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "whatsapp_settings" ADD COLUMN "api_url" text;--> statement-breakpoint
ALTER TABLE "whatsapp_settings" ADD COLUMN "country_code" varchar(3) DEFAULT '971' NOT NULL;--> statement-breakpoint
ALTER TABLE "whatsapp_settings" ADD COLUMN "remind_time" varchar(5) DEFAULT '09:00' NOT NULL;--> statement-breakpoint
ALTER TABLE "whatsapp_settings" ADD COLUMN "manager_phone" varchar(40);--> statement-breakpoint
ALTER TABLE "whatsapp_settings" ADD COLUMN "daily_report_time" varchar(5) DEFAULT '21:00' NOT NULL;--> statement-breakpoint
ALTER TABLE "whatsapp_settings" ADD COLUMN "last_reminder_on" date;--> statement-breakpoint
ALTER TABLE "whatsapp_settings" ADD COLUMN "last_report_on" date;--> statement-breakpoint
ALTER TABLE "whatsapp_messages" ADD CONSTRAINT "whatsapp_messages_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "whatsapp_messages_once_idx" ON "whatsapp_messages" USING btree ("subscription_id","kind") WHERE "whatsapp_messages"."subscription_id" IS NOT NULL AND "whatsapp_messages"."status" IN ('PENDING', 'SENT');--> statement-breakpoint
CREATE INDEX "whatsapp_messages_org_created_idx" ON "whatsapp_messages" USING btree ("organization_id","created_at");--> statement-breakpoint
ALTER TABLE "whatsapp_settings" ADD CONSTRAINT "whatsapp_settings_provider_v2_chk" CHECK ("whatsapp_settings"."provider" IN ('META_CLOUD', 'HTTP'));--> statement-breakpoint
ALTER TABLE "whatsapp_settings" ADD CONSTRAINT "whatsapp_settings_times_chk" CHECK ("whatsapp_settings"."remind_time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' AND "whatsapp_settings"."daily_report_time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');--> statement-breakpoint
ALTER TABLE "whatsapp_settings" ADD CONSTRAINT "whatsapp_settings_country_chk" CHECK ("whatsapp_settings"."country_code" ~ '^[1-9][0-9]{0,2}$');