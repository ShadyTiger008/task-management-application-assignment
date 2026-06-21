// 1. We import Injectable (so the chef can hire this pantry helper), OnModuleInit (run when the kitchen opens), and OnModuleDestroy (run when the kitchen closes).
import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
// 2. PrismaClient is the base robot that knows how to read/write to the database.
import { PrismaClient } from '@prisma/client';
// 3. PrismaPg is an adapter that helps Prisma talk to a PostgreSQL database.
import { PrismaPg } from '@prisma/adapter-pg';
// 4. Pool is from the 'pg' library. It manages a pool of active telephone lines (connections) to our database so we don't have to dial the number every single time.
import { Pool } from 'pg';

@Injectable()
// 5. PrismaService inherits (extends) PrismaClient, meaning it gets all the database query powers of PrismaClient, and implements initialization and shutdown hook listeners.
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  constructor() {
    // 6. We create a new connection Pool using the DATABASE_URL environment variable (the address of our database).
    const pool = new Pool({
      connectionString: process.env.DATABASE_URL,
    });
    // 7. We create a database adapter that hooks our pool to Prisma.
    const adapter = new PrismaPg(pool);
    // 8. We call the parent class constructor (super) with the adapter, telling the Prisma client how to talk to PostgreSQL.
    super({ adapter });
  }

  // 9. When the NestJS module starts up, we automatically establish the database connection.
  async onModuleInit() {
    await this.$connect();
  }

  // 10. When the NestJS module shuts down, we cleanly close the database connection.
  async onModuleDestroy() {
    await this.$disconnect();
  }
}
