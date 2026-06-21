// 1. Controller is the waiter who receives orders from customers. Get is a command saying 'please fetch something for me'.
import { Controller, Get } from '@nestjs/common';
// 2. We import our AppService chef to do the actual cooking of the response.
import { AppService } from './app.service';

// 3. The @Controller decorator tells the app that this class receives incoming requests (orders).
@Controller()
export class AppController {
  // 4. In the constructor, we hire the AppService chef and keep them handy as `this.appService`.
  constructor(private readonly appService: AppService) {}

  // 5. The @Get() decorator means: "When someone visits the home page of our backend, run this method."
  @Get()
  getHello(): string {
    // 6. We ask the AppService chef to cook the greeting message and return it to the customer.
    return this.appService.getHello();
  }
}
