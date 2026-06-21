// 1. We import 'zod', which is a validator library. It acts like a mold or stencil to verify that incoming data has the correct format and fields.
import { z } from 'zod';

// 2. SignupSchema defines the security rules when a new user registers an account.
export const SignupSchema = z.object({
  // 3. Name must be a string, at least 1 letter long, and maximum 100 letters long.
  name: z.string().min(1, 'Name is required').max(100),
  // 4. Email must be a valid email structure (like name@domain.com).
  email: z.string().email('Invalid email address'),
  // 5. Password must be a string and at least 6 characters long (so it's strong!).
  password: z.string().min(6, 'Password must be at least 6 characters long'),
  // 6. Role is optional and must be either 'USER' or 'ADMIN'.
  role: z.enum(['USER', 'ADMIN']).optional(),
});

// 7. LoginSchema defines the security rules when a user logs in.
export const LoginSchema = z.object({
  // 8. Must be a valid email.
  email: z.string().email('Invalid email address'),
  // 9. Password is required (must not be empty).
  password: z.string().min(1, 'Password is required'),
});

// 10. RefreshTokenSchema validates the token used to request a new session badge without logging in again.
export const RefreshTokenSchema = z.object({
  refreshToken: z.string().min(1, 'Refresh token is required'),
});

// 11. SignupDto is the TypeScript type blueprint (shape) for registering a user.
export class SignupDto {
  name!: string;
  email!: string;
  password!: string;
  role?: 'USER' | 'ADMIN';
}

// 12. LoginDto is the TypeScript type blueprint (shape) for logging in a user.
export class LoginDto {
  email!: string;
  password!: string;
}

// 13. RefreshTokenDto is the TypeScript type blueprint for the refresh token object.
export class RefreshTokenDto {
  refreshToken!: string;
}

// 14. UpdateProfileSchema defines rules for when a user wants to edit their profile information.
export const UpdateProfileSchema = z.object({
  name: z.string().min(1, 'Name is required').max(100),
});

// 15. UpdateProfileDto is the TypeScript type blueprint for updating profile information.
export class UpdateProfileDto {
  name!: string;
}
