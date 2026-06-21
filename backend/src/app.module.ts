// 1. Module is a decorator that tells NestJS this class is a 'Module' - like a box of toys that belongs together.
import { Module } from '@nestjs/common';
// 2. AppController is our main waiter who responds to the very basic root greetings (like saying 'Hello').
import { AppController } from './app.controller';
// 3. AppService is our main chef who cooks up the very basic root message responses.
import { AppService } from './app.service';
// 4. ConfigModule is a tool that lets our application read settings from the environment (.env file).
import { ConfigModule } from '@nestjs/config';
// 5. PrismaModule connects our application to our pantry database.
import { PrismaModule } from './prisma/prisma.module';
// 6. AuthModule handles password locks and user badges (sign-in, login, bouncers).
import { AuthModule } from './auth/auth.module';
// 7. TasksModule handles everything to do with creating, editing, and deleting task items.
import { TasksModule } from './tasks/tasks.module';
// 8. CloudinaryModule handles sending images and files to the cloud storage vault.
import { CloudinaryModule } from './cloudinary/cloudinary.module';

// 9. The @Module decorator groups all the parts of our application together.
@Module({
  imports: [
    // 10. We load the ConfigModule so the whole application can read our config settings (like secrets or passwords).
    ConfigModule.forRoot({
      isGlobal: true, // Making it global means all modules can use it without importing it again.
    }),
    PrismaModule, // Import database access.
    AuthModule, // Import security and sign-in features.
    TasksModule, // Import task-making features.
    CloudinaryModule, // Import image-uploading features.
  ],
  controllers: [AppController], // List the waiters for this module.
  providers: [AppService], // List the chefs/helpers for this module.
})
// 11. This is the main class representing the entire application blueprint.
export class AppModule {}
