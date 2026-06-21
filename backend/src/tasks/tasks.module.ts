// 1. Module is the decorator that defines a NestJS module.
import { Module } from '@nestjs/common';
// 2. TasksService handles the database CRUD logic for tasks.
import { TasksService } from './tasks.service';
// 3. TasksController handles HTTP API routes for task endpoints.
import { TasksController } from './tasks.controller';
// 4. We import AuthModule to access JwtAuthGuard, roles decorator, and user token checks.
import { AuthModule } from '../auth/auth.module';
// 5. We import CloudinaryModule to upload task attachments to cloud storage.
import { CloudinaryModule } from '../cloudinary/cloudinary.module';
// 6. TasksGateway is our Socket.io gateway to broadcast real-time updates to connected clients.
import { TasksGateway } from './tasks.gateway';

@Module({
  // 7. imports: bring in other modules we need to borrow services from.
  imports: [AuthModule, CloudinaryModule],
  // 8. controllers: register our HTTP waiter counter.
  controllers: [TasksController],
  // 9. providers: register the services and gateways created inside this module so NestJS can inject them.
  providers: [TasksService, TasksGateway],
  // 10. exports: make the services and gateways available to other modules if needed.
  exports: [TasksService, TasksGateway],
})
export class TasksModule {}
