// 1. NestFactory is a tool that helps us build our NestJS application, like a factory that makes a robot.
import { NestFactory } from '@nestjs/core';
// 2. AppModule is the main blueprint of our robot (application), telling it what modules it contains.
import { AppModule } from './app.module';
// 3. cookieParser is a plugin that helps our robot read 'cookies' (little secret notes stored in the user's browser).
import cookieParser from 'cookie-parser';

// 4. This is the main function that starts our application. We mark it as 'async' because starting a server takes a little time (like waiting for a cake to bake).
async function bootstrap() {
  // 5. Here, we ask NestFactory to create our app robot using the AppModule blueprint.
  const app = await NestFactory.create(AppModule);

  // 6. We tell the app robot to use the cookieParser so it can read cookies.
  app.use(cookieParser());

  // 7. CORS stands for Cross-Origin Resource Sharing. It's a security rule. By default, browsers block websites from talking to servers on different ports or domains.
  // We make a list of friendly websites (origins) that are allowed to talk to our server.
  const allowedOrigins = [
    'http://localhost:3000', // Our local React/Next.js frontend running on port 3000.
    'https://task-management-application-assignm.vercel.app', // Our live website on the internet.
  ];
  // 8. We also check if there are any other friendly websites listed in our environment variables (.env file).
  const frontendUrl = process.env.FRONTEND_URL;
  if (frontendUrl) {
    // 9. If we find any, we split them by commas (if there are multiple) and add them to our friendly list.
    allowedOrigins.push(...frontendUrl.split(',').map((url) => url.trim()));
  }

  // 10. We configure CORS on our app robot with our friendly list, allowed HTTP methods, and credential support (so cookies can be sent).
  app.enableCors({
    origin: allowedOrigins,
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    credentials: true,
  });

  // 11. We set the port number. We look at the computer's environment variables to see if there's a specific port to listen to, or we default to 3001.
  const port = process.env.PORT || 3001;
  // 12. We tell the app to start listening for incoming requests on that port.
  await app.listen(port);
  // 13. Finally, we print a happy message in the console to show that everything started successfully!
  console.log(`Application is running on: http://localhost:${port}`);
}
// 14. We call the bootstrap function to start the app.
bootstrap();
