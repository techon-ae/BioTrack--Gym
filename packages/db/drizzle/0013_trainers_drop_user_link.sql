-- Keep the trainers already named on memberships: one trainer per login that was used, named after the linked member, else the email or username.
INSERT INTO "trainers" ("organization_id", "name")
SELECT DISTINCT ON (s."organization_id", nm) s."organization_id", nm
FROM (
	SELECT s."organization_id", COALESCE(NULLIF(TRIM(tm."first_name" || ' ' || COALESCE(tm."last_name", '')), ''), u."email", u."username") AS nm
	FROM "member_subscriptions" s
	JOIN "users" u ON u."id" = s."trainer_user_id"
	LEFT JOIN "members" tm ON tm."id" = u."member_id"
) s
ON CONFLICT DO NOTHING;--> statement-breakpoint
UPDATE "member_subscriptions" s SET "trainer_id" = t."id"
FROM "users" u
LEFT JOIN "members" tm ON tm."id" = u."member_id"
JOIN "trainers" t ON t."organization_id" = u."organization_id"
	AND t."name" = COALESCE(NULLIF(TRIM(tm."first_name" || ' ' || COALESCE(tm."last_name", '')), ''), u."email", u."username")
WHERE u."id" = s."trainer_user_id";--> statement-breakpoint
ALTER TABLE "member_subscriptions" DROP COLUMN "trainer_user_id";
