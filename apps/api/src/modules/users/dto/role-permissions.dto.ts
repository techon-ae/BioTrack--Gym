import { ApiPropertyOptional } from "@nestjs/swagger";
import { IsEnum, IsObject, IsOptional, registerDecorator, type ValidationOptions } from "class-validator";
import { CRUD_ACTIONS, MODULE_KEYS, Role } from "@biometric/shared";

/** Every key must be a known module and every value only booleans for create/read/update/delete. */
function IsModulePermissionsMap(options?: ValidationOptions) {
  return (target: object, propertyName: string) =>
    registerDecorator({
      name: "isModulePermissionsMap",
      target: target.constructor,
      propertyName,
      options: {
        message: `modules must map known module keys to {${CRUD_ACTIONS.join(", ")}} booleans`,
        ...options,
      },
      validator: {
        validate(value: unknown) {
          if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
          return Object.entries(value).every(
            ([key, flags]) =>
              (MODULE_KEYS as readonly string[]).includes(key) &&
              typeof flags === "object" &&
              flags !== null &&
              Object.entries(flags).every(
                ([action, on]) => (CRUD_ACTIONS as readonly string[]).includes(action) && typeof on === "boolean",
              ),
          );
        },
      },
    });
}

export class UpdateRolePermissionsDto {
  @ApiPropertyOptional({
    enum: Role,
    description: "Role identifier (optional in body since it is in route param)",
    example: Role.BRANCH_ADMIN,
  })
  @IsOptional()
  @IsEnum(Role)
  role?: Role;

  @ApiPropertyOptional({
    description: "Per-module rights. Only the modules and actions you send are changed.",
    example: { departments: { read: true, create: true, update: true, delete: false } },
  })
  @IsOptional()
  @IsObject()
  @IsModulePermissionsMap()
  modules?: Record<string, { create?: boolean; read?: boolean; update?: boolean; delete?: boolean }>;
}
