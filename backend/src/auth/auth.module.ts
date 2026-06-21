// 1. Module is the decorator that defines a NestJS module.
import { Module } from '@nestjs/common';
// 2. We import our AuthService which handles registration, password checking, and tokens.
import { AuthService } from './auth.service';
// 3. We import our AuthController which is the waiter counter handling auth requests.
import { AuthController } from './auth.controller';
// 4. We import NestJS JwtModule to create and sign user badges (JSON Web Tokens).
import { JwtModule } from '@nestjs/jwt';
// 5. ConfigModule lets this module read configuration variables (like secrets).
import { ConfigModule } from '@nestjs/config';
// 6. CloudinaryModule lets this module upload profile avatars.
import { CloudinaryModule } from '../cloudinary/cloudinary.module';

@Module({
  imports: [
    // 7. We register the JwtModule so we can sign/verify security tokens. We pass an empty configuration because we will configure it dynamically inside AuthService using the ConfigService.
    JwtModule.register({}),
    ConfigModule,
    CloudinaryModule,
  ],
  // 8. providers registers AuthService so it can be injected.
  providers: [AuthService],
  // 9. controllers registers AuthController to handle incoming HTTP routes like '/auth/signup'.
  controllers: [AuthController],
  // 10. exports makes AuthService and JwtModule available to other modules (so the task module bouncers can verify badges!).
  exports: [AuthService, JwtModule],
})
// 11. This is the AuthModule class.
export class AuthModule {}
