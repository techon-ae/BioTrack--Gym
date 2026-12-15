CREATE TYPE "public"."door_anti_passback" AS ENUM('NONE', 'IN', 'OUT');--> statement-breakpoint
CREATE SEQUENCE "public"."device_command_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;--> statement-breakpoint
CREATE TABLE "areas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"name" varchar(100) NOT NULL,
	"description" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "device_commands" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"device_id" uuid NOT NULL,
	"kind" varchar(30) NOT NULL,
	"params" jsonb,
	"state" varchar(12) DEFAULT 'PENDING' NOT NULL,
	"command_seq" bigint DEFAULT nextval('device_command_seq') NOT NULL,
	"line" text,
	"result" text,
	"requested_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sent_at" timestamp with time zone,
	"finished_at" timestamp with time zone,
	CONSTRAINT "device_commands_state_chk" CHECK ("device_commands"."state" IN ('PENDING', 'SENT', 'DONE', 'FAILED'))
);
--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN "area_id" uuid;--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN "license_number" varchar(120);--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN "license_expires_on" date;--> statement-breakpoint
ALTER TABLE "doors" ADD COLUMN "area_id" uuid;--> statement-breakpoint
ALTER TABLE "doors" ADD COLUMN "anti_passback" "door_anti_passback" DEFAULT 'NONE' NOT NULL;--> statement-breakpoint
ALTER TABLE "gym_settings" ADD COLUMN "door_access_follows_plan" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "areas" ADD CONSTRAINT "areas_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "areas" ADD CONSTRAINT "areas_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "device_commands" ADD CONSTRAINT "device_commands_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "device_commands" ADD CONSTRAINT "device_commands_device_id_devices_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."devices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "device_commands" ADD CONSTRAINT "device_commands_requested_by_user_id_users_id_fk" FOREIGN KEY ("requested_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "areas_org_branch_name_idx" ON "areas" USING btree ("organization_id","branch_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "device_commands_seq_idx" ON "device_commands" USING btree ("command_seq");--> statement-breakpoint
CREATE INDEX "device_commands_device_created_idx" ON "device_commands" USING btree ("device_id","created_at");--> statement-breakpoint
CREATE INDEX "device_commands_device_state_idx" ON "device_commands" USING btree ("device_id","state");--> statement-breakpoint
ALTER TABLE "devices" ADD CONSTRAINT "devices_area_id_areas_id_fk" FOREIGN KEY ("area_id") REFERENCES "public"."areas"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "doors" ADD CONSTRAINT "doors_area_id_areas_id_fk" FOREIGN KEY ("area_id") REFERENCES "public"."areas"("id") ON DELETE set null ON UPDATE no action;