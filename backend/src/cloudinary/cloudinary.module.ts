// 1. Module is the decorator that defines a NestJS module.
import { Module } from '@nestjs/common';
// 2. We import our CloudinaryService which handles actual image uploads.
import { CloudinaryService } from './cloudinary.service';

@Module({
  // 3. providers makes CloudinaryService instantiated and managed by the NestJS dependency injection system.
  providers: [CloudinaryService],
  // 4. exports makes CloudinaryService available for other modules (like TasksModule) to import and use.
  exports: [CloudinaryService],
})
// 5. This is the CloudinaryModule class.
export class CloudinaryModule {}
