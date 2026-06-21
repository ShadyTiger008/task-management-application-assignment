// 1. Injectable is a decorator that tells NestJS this class can be hired and used (injected) by other classes, like a chef who can be hired by any kitchen.
import { Injectable } from '@nestjs/common';

// 2. The @Injectable() decorator makes this class available to be used elsewhere.
@Injectable()
export class AppService {
  // 3. This is a simple function that returns a friendly 'Hello World!' text string when called.
  getHello(): string {
    return 'Hello World!';
  }
}
