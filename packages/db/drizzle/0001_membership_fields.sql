ALTER TABLE "member_subscriptions" ADD COLUMN "invoice_number" varchar(40);--> statement-breakpoint
UPDATE "member_subscriptions" s SET "invoice_number" = 'MS-' || lpad(x.n::text, 6, '0') FROM (SELECT "id", row_number() OVER (PARTITION BY "organization_id" ORDER BY "created_at", "id") AS n FROM "member_subscriptions") x WHERE s."id" = x."id" AND s."invoice_number" IS NULL;--> statement-breakpoint
ALTER TABLE "member_subscriptions" ALTER COLUMN "invoice_number" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "member_subscriptions" ADD COLUMN "trainer_user_id" uuid;--> statement-breakpoint
ALTER TABLE "member_subscriptions" ADD COLUMN "permitted_days" jsonb;--> statement-breakpoint
ALTER TABLE "subscription_plans" ADD COLUMN "permitted_days" jsonb;--> statement-breakpoint
ALTER TABLE "member_subscriptions" ADD CONSTRAINT "member_subscriptions_trainer_user_id_users_id_fk" FOREIGN KEY ("trainer_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "member_subscriptions_org_invoice_idx" ON "member_subscriptions" USING btree ("organization_id","invoice_number");