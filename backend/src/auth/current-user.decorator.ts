// 1. We import createParamDecorator (to make a custom parameter label) and ExecutionContext (which lets us look inside the ongoing request).
import { createParamDecorator, ExecutionContext } from '@nestjs/common';

// 2. We create a custom label @CurrentUser() that we can use inside controller methods to easily get the logged-in user object.
export const CurrentUser = createParamDecorator(
  (data: unknown, ctx: ExecutionContext) => {
    // 3. We switch to the HTTP context and grab the incoming request object.
    const request = ctx.switchToHttp().getRequest();
    // 4. We return the user object that our JwtAuthGuard bouncer previously attached to the request.
    return request.user;
  },
);
