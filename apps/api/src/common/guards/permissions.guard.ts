import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Role, hasPermission } from "@biometric/shared";
import {
  PERMISSIONS_KEY,
  ROLES_KEY,
  type PermissionKey,
} from "../decorators/access.decorator";
import type { UserResponseDto } from "../../modules/auth/dto/user-response.dto";

/**
 * Enforces @RequireRoles / @RequirePermission. Must run after JwtAuthGuard,
 * which attaches the user (with effective permissions) to the request.
 * Handlers without either decorator are left open to any authenticated user.
 */
@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const targets = [context.getHandler(), context.getClass()];
    const permissions = this.reflector.getAllAndOverride<PermissionKey[]>(PERMISSIONS_KEY, targets);
    const roles = this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, targets);

    if (!permissions?.length && !roles?.length) return true;

    const user = context.switchToHttp().getRequest().user as UserResponseDto | undefined;
    if (!user) throw new UnauthorizedException();

    if (roles?.length && !roles.includes(user.role as Role)) {
      throw new ForbiddenException("Your role is not permitted to perform this action.");
    }

    if (
      permissions?.length &&
      user.role !== Role.COMPANY_ADMIN &&
      !permissions.some(([module, action]) => hasPermission(user.permissions?.modules, module, action))
    ) {
      throw new ForbiddenException("You do not have permission to perform this action.");
    }

    return true;
  }
}
