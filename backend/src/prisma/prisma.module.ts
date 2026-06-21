// 1. Global makes this module available to everyone everywhere. Module defines a group of related code.
import { Global, Module } from '@nestjs/common';
// 2. We import our PrismaService database helper.
import { PrismaService } from './prisma.service';

// 3. The @Global() decorator means other modules don't need to manually import this module; they can just use PrismaService directly.
@Global()
@Module({
  // 4. providers lists the helper classes that belong to this module.
  providers: [PrismaService],
  // 5. exports makes the PrismaService available to other modules.
  exports: [PrismaService],
})
// 6. This is the PrismaModule class.
export class PrismaModule {}
