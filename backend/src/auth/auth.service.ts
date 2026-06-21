// 1. We import helper exceptions from NestJS to raise warnings (e.g. Unauthorized when passwords don't match, Conflict when emails are taken).
import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
// 2. We import our Prisma database manager to talk to our user database tables.
import { PrismaService } from '../prisma/prisma.service';
// 3. We import the clean data structures for signups and logins.
import { SignupDto, LoginDto } from './auth.dto';
// 4. We import bcryptjs, which is a tool to hash (scramble) passwords so hackers can't read them.
import * as bcrypt from 'bcryptjs';
// 5. We import JwtService, which issues signed security badges (tokens) to logged-in users.
import { JwtService } from '@nestjs/jwt';
// 6. We import ConfigService to read configuration values (like secrets).
import { ConfigService } from '@nestjs/config';
// 7. We import CloudinaryService to upload profile pictures.
import { CloudinaryService } from '../cloudinary/cloudinary.service';

@Injectable()
export class AuthService {
  // 8. In the constructor, we hire our database assistant, badge maker, configuration reader, and file uploader.
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
    private configService: ConfigService,
    private cloudinaryService: CloudinaryService,
  ) {}

  // 9. signup registers a new user into our system.
  async signup(dto: SignupDto) {
    // 10. Check if a user with this email already exists in our database. We trim spaces and lowercase the email.
    const existingUser = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase().trim() },
    });

    // 11. If we find someone with that email, we throw an error because two users cannot share the same email.
    if (existingUser) {
      throw new ConflictException('Email is already registered');
    }

    // 12. We scramble (hash) the user's password using bcrypt. The number 10 is the number of times we mix up the password.
    const hashedPassword = await bcrypt.hash(dto.password, 10);

    // 13. We save the new user record in the database using Prisma.
    const user = await this.prisma.user.create({
      data: {
        name: dto.name.trim(),
        email: dto.email.toLowerCase().trim(),
        password: hashedPassword,
        role: dto.role || 'USER', // Default role is USER if none is specified.
      },
    });

    // 14. We generate security badges (tokens) for this user so they are immediately logged in.
    const tokens = await this.generateTokens(user.id);

    // 15. Return the user info (without the password!) and the tokens.
    return {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        avatarUrl: user.avatarUrl,
        role: user.role,
        createdAt: user.createdAt,
      },
      ...tokens,
    };
  }

  // 16. login signs in an existing user.
  async login(dto: LoginDto) {
    // 17. Search for a user with the provided email.
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase().trim() },
    });

    // 18. If no user is found, we throw an unauthorized error.
    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }

    // 19. Compare the incoming password with the scrambled (hashed) password stored in our database.
    const isPasswordValid = await bcrypt.compare(dto.password, user.password);
    // 20. If they don't match, we throw an unauthorized error.
    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    // 21. If password is correct, generate new tokens (badges) for this session.
    const tokens = await this.generateTokens(user.id);

    // 22. Return user info and tokens.
    return {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        avatarUrl: user.avatarUrl,
        role: user.role,
        createdAt: user.createdAt,
      },
      ...tokens,
    };
  }

  // 23. logout revokes the user's active session tokens.
  async logout(userId: string, accessToken: string, refreshToken?: string) {
    // 24. Delete the active access token session from the database.
    await this.prisma.userToken.deleteMany({
      where: {
        userId,
        token: accessToken,
      },
    });

    // 25. If a refresh token is also provided, delete it too.
    if (refreshToken) {
      await this.prisma.userRefreshToken.deleteMany({
        where: {
          userId,
          token: refreshToken,
        },
      });
    }

    return { message: 'Logged out successfully' };
  }

  // 26. logoutAll logs the user out of all devices (phones, computers, etc.) by destroying all their sessions.
  async logoutAll(userId: string) {
    // 27. Delete all access tokens.
    await this.prisma.userToken.deleteMany({
      where: { userId },
    });
    // 28. Delete all refresh tokens.
    await this.prisma.userRefreshToken.deleteMany({
      where: { userId },
    });

    return { message: 'Logged out from all devices successfully' };
  }

  // 29. refreshToken exchanges a valid refresh token for a brand new short-lived access token.
  async refreshToken(refreshToken: string) {
    let payload: any;
    try {
      // 30. Verify the signature of the refresh token using our secret key.
      payload = this.jwtService.verify(refreshToken, {
        secret: this.configService.get<string>('JWT_REFRESH_SECRET'),
      });
    } catch (err) {
      // 31. If the token is tampered with or invalid, reject it.
      throw new UnauthorizedException('Invalid refresh token');
    }

    const userId = payload.sub; // The user ID is stored in the 'sub' field of the token.

    // 32. Look up the refresh token in our database to make sure it hasn't been revoked.
    const dbRefreshToken = await this.prisma.userRefreshToken.findFirst({
      where: {
        userId,
        token: refreshToken,
      },
    });

    // 33. If we don't find it, it means the token was already revoked or deleted.
    if (!dbRefreshToken) {
      throw new UnauthorizedException(
        'Refresh token not found or already revoked',
      );
    }

    // 34. Check if the refresh token has expired.
    if (new Date() > new Date(dbRefreshToken.expiresAt)) {
      // 35. Clean up the expired token from the database and tell the user they must log in again.
      await this.prisma.userRefreshToken.delete({
        where: { id: dbRefreshToken.id },
      });
      throw new UnauthorizedException('Refresh token has expired');
    }

    // 36. Generate a new short-lived access token (valid for 15 minutes).
    const accessToken = this.jwtService.sign(
      { sub: userId },
      {
        secret: this.configService.get<string>('JWT_SECRET'),
        expiresIn: '15m',
      },
    );

    // 37. Clean up old access tokens older than 1 hour to keep our database tidy.
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    await this.prisma.userToken.deleteMany({
      where: {
        userId,
        createdAt: { lt: oneHourAgo },
      },
    });

    // 38. Save the newly created access token in the database.
    await this.prisma.userToken.create({
      data: {
        userId,
        token: accessToken,
      },
    });

    // 39. Return the new access token along with the same refresh token.
    return {
      accessToken,
      refreshToken,
    };
  }

  // 40. getProfile returns the profile details of the user.
  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });
    if (!user) {
      throw new UnauthorizedException('User not found');
    }
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      avatarUrl: user.avatarUrl,
      role: user.role,
      createdAt: user.createdAt,
    };
  }

  // 41. updateProfile updates the name of the user.
  async updateProfile(userId: string, name: string) {
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { name: name.trim() },
    });
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      avatarUrl: user.avatarUrl,
      role: user.role,
      createdAt: user.createdAt,
    };
  }

  // 42. generateAvatar creates a random avatar image using Unsplash portraits or a robot icon fallback.
  async generateAvatar(userId: string) {
    const accessKey = this.configService.get<string>('UNSPLASH_ACCESS_KEY');
    // Default to a fun robot avatar from Dicebear if no Unsplash key is found.
    let avatarUrl = `https://api.dicebear.com/7.x/bottts/svg?seed=${userId}-${Date.now()}`;

    if (accessKey) {
      try {
        // 43. We fetch a random square portrait/face photo from Unsplash.
        const response = await fetch(
          'https://api.unsplash.com/photos/random?query=portrait,face,avatar&orientation=squarish',
          {
            headers: {
              Authorization: `Client-ID ${accessKey}`,
            },
          },
        );

        if (response.ok) {
          const data = await response.json();
          const imageUrl = data?.urls?.small || data?.urls?.regular;
          if (imageUrl) {
            avatarUrl = imageUrl;
          }
        } else {
          console.error(
            'Unsplash API error:',
            response.status,
            await response.text(),
          );
        }
      } catch (err) {
        console.error('Failed to fetch from Unsplash:', err);
      }
    } else {
      console.warn('UNSPLASH_ACCESS_KEY is not configured, using fallback');
    }

    // 44. Update the user's avatar URL in the database.
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { avatarUrl },
    });

    return { avatarUrl: user.avatarUrl };
  }

  // 45. uploadAvatar uploads a custom image file to Cloudinary and saves its URL as the user's avatar.
  async uploadAvatar(userId: string, file: Express.Multer.File) {
    const uploadResult = await this.cloudinaryService.uploadFile(
      file,
      'avatars',
    );
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { avatarUrl: uploadResult.secure_url },
    });
    return { avatarUrl: user.avatarUrl };
  }

  // 46. getAllUsers lists the id, name, email, and role of all registered users, sorted alphabetically.
  async getAllUsers() {
    return this.prisma.user.findMany({
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
      },
      orderBy: { name: 'asc' },
    });
  }

  // 47. generateTokens is a private helper that builds and saves the short-lived access token and long-lived refresh token.
  private async generateTokens(userId: string) {
    // 48. Sign the access token using our secret key, lasting 15 minutes.
    const accessToken = this.jwtService.sign(
      { sub: userId },
      {
        secret: this.configService.get<string>('JWT_SECRET'),
        expiresIn: '15m',
      },
    );

    // 49. Sign the refresh token using our refresh secret key, lasting 7 days.
    const refreshToken = this.jwtService.sign(
      { sub: userId },
      {
        secret: this.configService.get<string>('JWT_REFRESH_SECRET'),
        expiresIn: '7d',
      },
    );

    // 50. Clean up access tokens older than 1 hour for database cleanliness.
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    await this.prisma.userToken.deleteMany({
      where: {
        userId,
        createdAt: { lt: oneHourAgo },
      },
    });

    // 51. Save the new access token in the database.
    await this.prisma.userToken.create({
      data: {
        userId,
        token: accessToken,
      },
    });

    // 52. Save the new refresh token in the database, setting its expiration date to 7 days from now.
    await this.prisma.userRefreshToken.create({
      data: {
        userId,
        token: refreshToken,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days
      },
    });

    return {
      accessToken,
      refreshToken,
    };
  }
}
