ALTER TABLE "whatsapp_settings" ADD COLUMN "send_reminders" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "whatsapp_settings" ADD COLUMN "send_balance" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "whatsapp_settings" ADD COLUMN "send_renewal" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "whatsapp_settings" ADD COLUMN "send_daily_report" boolean DEFAULT true NOT NULL;