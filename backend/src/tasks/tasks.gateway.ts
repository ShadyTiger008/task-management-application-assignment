
/*
import { 
  WebSocketGateway, 
  WebSocketServer, 
  SubscribeMessage, 
  OnGatewayConnection, 
  OnGatewayDisconnect 
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';

// 1. @WebSocketGateway allows our NestJS app to listen for WebSocket connections.
// cors: { origin: '*' } permits our frontend app to connect to this socket server.
@WebSocketGateway({ cors: { origin: '*' } })
export class TasksGateway implements OnGatewayConnection, OnGatewayDisconnect {
  
  // 2. The @WebSocketServer decorator gives us access to the main Socket.io Server instance.
  // We use this to broadcast messages to all connected users.
  @WebSocketServer()
  server!: Server;

  // 3. This runs automatically whenever a new client (like the frontend page) connects.
  // connection code, disconnect and task change event here
 
}
*/

