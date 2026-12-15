DROP INDEX "whatsapp_messages_once_idx";--> statement-breakpoint
ALTER TABLE "whatsapp_messages" ADD COLUMN "slot" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "whatsapp_settings" ADD COLUMN "remind_days" integer[] DEFAULT '{7,3}'::integer[] NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "whatsapp_messages_once_v2_idx" ON "whatsapp_messages" USING btree ("subscription_id","kind","slot") WHERE "whatsapp_messages"."subscription_id" IS NOT NULL AND "whatsapp_messages"."status" IN ('PENDING', 'SENT');--> statement-breakpoint
ALTER TABLE "whatsapp_settings" ADD CONSTRAINT "whatsapp_settings_remind_days_chk" CHECK (cardinality("whatsapp_settings"."remind_days") BETWEEN 1 AND 5);