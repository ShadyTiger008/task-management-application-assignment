// 1. We import tools from NestJS:
// - Controller: The waiter counter that handles authentication requests.
// - Post/Get/Patch: The types of orders (POST is for submitting new items, GET is for asking for things, PATCH is for updating things).
// - Body: The actual order details sent inside the request.
// - UsePipes: Enforces our data validations (Zod order inspector).
// - UseGuards: Enforces security check bouncers.
// - Request/Req/Res: The incoming message request and outgoing delivery response.
// - HttpCode/HttpStatus: The standard status numbers (like 200 OK or 400 Bad Request).
// - UploadedFile/UseInterceptors: Tools to handle file uploads (like avatar images).
import {
  Controller,
  Post,
  Body,
  UsePipes,
  UseGuards,
  Request,
  HttpCode,
  HttpStatus,
  Req,
  Res,
  UnauthorizedException,
  Get,
  Patch,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
} from '@nestjs/common';
import * as express from 'express';
import { FileInterceptor } from '@nestjs/platform-express';
import { AuthService } from './auth.service';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import {
  SignupSchema,
  SignupDto,
  LoginSchema,
  LoginDto,
  UpdateProfileSchema,
  UpdateProfileDto,
} from './auth.dto';
import { JwtAuthGuard } from './jwt-auth.guard';
import { CurrentUser } from './current-user.decorator';
import { RolesGuard } from './roles.guard';
import { Roles } from './roles.decorator';

// 2. Cookie settings: Cookies are little secret sticky notes the server sticks inside the browser.
// - httpOnly: true means only the browser's system can touch the cookie, keeping JavaScript scripts from stealing it (super secure!).
// - maxAge: 7 days. The browser will keep this note for 7 days before throwing it away.
const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: false, // Set to true in production if HTTPS is used
  sameSite: 'lax' as const,
  path: '/',
  maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days in ms
};

// 3. We define the controller path as '/auth'. Any request starting with '/auth' will come here!
@Controller('auth')
export class AuthController {
  // 4. We hire our AuthService chef to handle the logic.
  constructor(private authService: AuthService) {}

  // 5. POST /auth/signup: Registers a new user account.
  @Post('signup')
  // We use our ZodValidationPipe order inspector to check if the registration data matches SignupSchema rules.
  @UsePipes(new ZodValidationPipe(SignupSchema))
  async signup(
    @Body() dto: SignupDto,
    @Res({ passthrough: true }) res: express.Response, // We request the response object so we can write cookies.
  ) {
    // We tell the chef to make a new user profile.
    const result = await this.authService.signup(dto);
    // We stick the refresh token inside the browser's cookie storage.
    res.cookie('refreshToken', result.refreshToken, COOKIE_OPTIONS);
    // We send back the user profile details and the short-term access token.
    return {
      user: result.user,
      accessToken: result.accessToken,
    };
  }

  // 6. POST /auth/login: Logs in an existing user.
  @Post('login')
  @HttpCode(HttpStatus.OK) // Sets the success HTTP status to 200 OK (default is 201 Created for POSTs).
  @UsePipes(new ZodValidationPipe(LoginSchema))
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: express.Response,
  ) {
    // Chef verifies the credentials.
    const result = await this.authService.login(dto);
    // Stick the refresh token in browser cookies.
    res.cookie('refreshToken', result.refreshToken, COOKIE_OPTIONS);
    // Return user info and access token.
    return {
      user: result.user,
      accessToken: result.accessToken,
    };
  }

  // 7. POST /auth/logout: Logs the user out of the current device.
  @Post('logout')
  @UseGuards(JwtAuthGuard) // Bouncer checks that the user is logged in before letting them log out.
  @HttpCode(HttpStatus.OK)
  async logout(
    @CurrentUser() user: any, // Extract the logged-in user details.
    @Request() req: any, // Get request info.
    @Req() expressReq: express.Request, // Get the raw Express request to read cookies.
    @Res({ passthrough: true }) res: express.Response,
  ) {
    // Find the refresh token from the browser cookies.
    const refreshToken = expressReq.cookies['refreshToken'];
    // Call chef to delete these active session tokens from our database.
    const result = await this.authService.logout(
      user.id,
      req.token,
      refreshToken,
    );
    // Erase the cookie note from the browser.
    res.clearCookie('refreshToken', {
      httpOnly: true,
      secure: false,
      sameSite: 'lax',
      path: '/',
    });
    return result;
  }

  // 8. POST /auth/logout-all: Logs out of all devices (phones, computers, etc.)
  @Post('logout-all')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async logoutAll(
    @CurrentUser() user: any,
    @Res({ passthrough: true }) res: express.Response,
  ) {
    // Tell chef to clear all user session tokens.
    const result = await this.authService.logoutAll(user.id);
    // Clear cookies.
    res.clearCookie('refreshToken', {
      httpOnly: true,
      secure: false,
      sameSite: 'lax',
      path: '/',
    });
    return result;
  }

  // 9. POST /auth/refresh: Exchange a refresh token cookie for a brand new access token.
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(
    @Req() req: express.Request,
    @Res({ passthrough: true }) res: express.Response,
  ) {
    // Read refresh token from browser cookies.
    const refreshToken = req.cookies['refreshToken'];
    if (!refreshToken) {
      // If none is found, we throw a fit (401 Unauthorized error).
      throw new UnauthorizedException('Refresh token is required');
    }
    // Chef verifies the refresh token and gives us a new access token.
    const result = await this.authService.refreshToken(refreshToken);
    // Keep refresh token fresh by updating cookie.
    res.cookie('refreshToken', result.refreshToken, COOKIE_OPTIONS);
    return {
      accessToken: result.accessToken,
    };
  }

  // 10. GET /auth/profile: Fetches current user profile.
  @Get('profile')
  @UseGuards(JwtAuthGuard) // Only logged-in users can view profiles.
  async getProfile(@CurrentUser() user: any) {
    // Ask chef to fetch user profile details.
    return this.authService.getProfile(user.id);
  }

  // 11. PATCH /auth/profile: Updates the user's profile information.
  @Patch('profile')
  @UseGuards(JwtAuthGuard)
  @UsePipes(new ZodValidationPipe(UpdateProfileSchema))
  async updateProfile(@CurrentUser() user: any, @Body() dto: UpdateProfileDto) {
    // Tell chef to write down the new name.
    return this.authService.updateProfile(user.id, dto.name);
  }

  // 12. POST /auth/profile/avatar/generate: Generates a random profile picture.
  @Post('profile/avatar/generate')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async generateAvatar(@CurrentUser() user: any) {
    // Ask chef to pick a random avatar image.
    return this.authService.generateAvatar(user.id);
  }

  // 13. POST /auth/profile/avatar/upload: Uploads a custom file as the user's avatar.
  @Post('profile/avatar/upload')
  @UseGuards(JwtAuthGuard)
  // Use FileInterceptor to catch the file named 'file' inside form-data uploads.
  @UseInterceptors(FileInterceptor('file'))
  async uploadAvatar(
    @CurrentUser() user: any,
    @UploadedFile() file: Express.Multer.File, // Grab the uploaded file buffer.
  ) {
    if (!file) {
      // If the user forgot to attach a file, raise an error.
      throw new BadRequestException('No file uploaded');
    }
    // Ask chef to send the file to the cloud and save it as user's avatar.
    return this.authService.uploadAvatar(user.id, file);
  }

  // 14. GET /auth/users: Admin-only route to list all users.
  @Get('users')
  // We use both guards. JwtAuthGuard checks if user is logged in, and RolesGuard checks their role.
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN') // The Roles decorator sets metadata saying only ADMINs are allowed here.
  async getAllUsers() {
    // Ask chef to list everyone.
    return this.authService.getAllUsers();
  }
}
