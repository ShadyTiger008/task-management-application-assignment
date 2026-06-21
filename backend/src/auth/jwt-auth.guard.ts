// 1. CanActivate is the interface that all bouncers (guards) must implement. ExecutionContext is our radar to inspect requests.
import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
// 2. We use JwtService to read and check the signatures on security tokens.
import { JwtService } from '@nestjs/jwt';
// 3. ConfigService helps us read the secret password (JWT_SECRET) used to sign tokens.
import { ConfigService } from '@nestjs/config';
// 4. PrismaService lets us check if the token has been revoked or deleted from our database.
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
// 5. JwtAuthGuard acts as a security guard. It decides if a user is allowed to access a route or not.
export class JwtAuthGuard implements CanActivate {
  constructor(
    private jwtService: JwtService,
    private configService: ConfigService,
    private prisma: PrismaService,
  ) {}

  // 6. canActivate runs automatically before a request reaches the controller. It returns true if allowed, and throws an error if blocked.
  async canActivate(context: ExecutionContext): Promise<boolean> {
    // 7. Get the incoming HTTP request.
    const request = context.switchToHttp().getRequest();
    // 8. Call our helper method to extract the security token from the request headers.
    const token = this.extractTokenFromHeader(request);

    // 9. If there is no token, we block the request and raise a 401 Unauthorized warning.
    if (!token) {
      throw new UnauthorizedException('Access token missing');
    }

    try {
      // 10. We check the token using our secret key to verify it is genuine and has not expired.
      const payload = this.jwtService.verify(token, {
        secret: this.configService.get<string>('JWT_SECRET'),
      });

      // 11. We check our database to ensure this specific token hasn't been logged out or revoked.
      const tokenExists = await this.prisma.userToken.findFirst({
        where: {
          userId: payload.sub, // sub stands for subject, which is the user ID.
          token,
        },
      });

      // 12. If the token is not in the database, it's invalid (revoked).
      if (!tokenExists) {
        throw new UnauthorizedException('Token is revoked or invalid');
      }

      // 13. We search for the user in our database using the user ID from the token payload.
      const user = await this.prisma.user.findUnique({
        where: { id: payload.sub },
      });

      // 14. If the user doesn't exist anymore, raise an error.
      if (!user) {
        throw new UnauthorizedException('User not found');
      }

      // 15. We attach the user details and the token to the request object.
      // This makes it easy for other parts of the kitchen (controllers/services) to know who made the request!
      request.user = {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      };
      request.token = token;

      // 16. Return true to let the request pass through!
      return true;
    } catch (err) {
      // 17. If verification failed (expired or bad signature), block the request.
      throw new UnauthorizedException('Invalid or expired access token');
    }
  }

  // 18. This helper method extracts the token from the 'Authorization' header.
  // The header usually looks like: "Bearer abc123xyz..."
  private extractTokenFromHeader(request: any): string | undefined {
    // 19. We split the header value by spaces.
    const [type, token] = request.headers.authorization?.split(' ') ?? [];
    // 20. If the first part is 'Bearer', we return the token part. Otherwise, return undefined.
    return type === 'Bearer' ? token : undefined;
  }
}
