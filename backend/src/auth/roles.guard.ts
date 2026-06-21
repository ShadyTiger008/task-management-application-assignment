// 1. CanActivate decides if the user is allowed to proceed. ForbiddenException is a 403 error meaning "Keep Out!".
import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
// 2. Reflector is a NestJS utility that reads metadata tags (like @Roles('ADMIN')) attached to routes.
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from './roles.decorator';

@Injectable()
// 3. RolesGuard is the second bouncer. After JwtAuthGuard verifies who the user is, RolesGuard checks if they have the right rank (role).
export class RolesGuard implements CanActivate {
  // 4. We hire a Reflector in the constructor to read route tags.
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    // 5. Read the required roles for this route using Reflector.
    // It checks both the handler function (method) and the class (controller) level for @Roles tags.
    const requiredRoles = this.reflector.getAllAndOverride<string[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );

    // 6. If the route does not specify any required roles, everyone is allowed!
    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    // 7. Get the incoming HTTP request.
    const request = context.switchToHttp().getRequest();
    // 8. Grab the user object that JwtAuthGuard attached to the request earlier.
    const user = request.user;

    // 9. If there's no user, raise an authentication error.
    if (!user) {
      throw new ForbiddenException('Authentication required');
    }

    // 10. Check if the user's role is in the list of required roles.
    const hasRole = requiredRoles.includes(user.role);
    // 11. If not, block them with a 403 Forbidden error!
    if (!hasRole) {
      throw new ForbiddenException(
        'You do not have permission to access this resource',
      );
    }

    // 12. Return true to let the request pass.
    return true;
  }
}
