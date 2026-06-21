// 1. SetMetadata is a built-in NestJS tool that attaches custom tags or labels to classes or methods.
import { SetMetadata } from '@nestjs/common';

// 2. ROLES_KEY is the internal name/label key we use to store our roles list.
export const ROLES_KEY = 'roles';

// 3. We create a custom decorator called @Roles(...roles).
// This lets us tag controller methods (e.g. @Roles('ADMIN')) so our RolesGuard bouncer knows who is allowed to enter!
export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);
