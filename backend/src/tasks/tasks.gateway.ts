// 1. We import decorators and hooks from NestJS WebSockets to establish real-time connections.
import {
  WebSocketGateway,
  WebSocketServer,
  OnGatewayConnection,
  OnGatewayDisconnect,
} from '@nestjs/websockets';
// 2. We import Socket.io's server and connection socket interfaces.
import { Server, Socket } from 'socket.io';
// 3. We import jwt and config services to read and verify tokens sent during connection handshakes.
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
// 4. We import PrismaService to verify the user token exists in the database.
import { PrismaService } from '../prisma/prisma.service';

// 5. WebSocketGateway opens up a port/path for WebSocket connections. We allow CORS from any origin (*) for simplicity in development.
@WebSocketGateway({ cors: { origin: '*' } })
export class TasksGateway implements OnGatewayConnection, OnGatewayDisconnect {
  // 6. WebSocketServer gives us the raw Socket.io server instance to send messages to client rooms.
  @WebSocketServer()
  server!: Server;

  // 7. Constructor injects JWT, config, and Prisma services to verify incoming connections.
  constructor(
    private jwtService: JwtService,
    private configService: ConfigService,
    private prisma: PrismaService,
  ) {}

  // 8. handleConnection runs automatically when a client attempts to connect to the WebSocket server.
  async handleConnection(client: Socket) {
    try {
      // 9. Extract the JWT token from the client's handshake authentication payload or query parameter.
      const token =
        client.handshake.auth?.token || client.handshake.query?.token;

      // 10. If there is no token, reject the connection immediately.
      if (!token) {
        console.warn(
          `WebSocket connection rejected: token missing (client: ${client.id})`,
        );
        client.disconnect();
        return;
      }

      // 11. Verify the JWT token signature using our secret.
      const payload = this.jwtService.verify(token, {
        secret: this.configService.get<string>('JWT_SECRET'),
      });

      // 12. Check the database to make sure the token is still valid (not logged out or revoked).
      const tokenExists = await this.prisma.userToken.findFirst({
        where: {
          userId: payload.sub,
          token,
        },
      });

      if (!tokenExists) {
        console.warn(
          `WebSocket connection rejected: token is revoked (client: ${client.id})`,
        );
        client.disconnect();
        return;
      }

      // 13. Fetch user details to make sure the user profile still exists.
      const user = await this.prisma.user.findUnique({
        where: { id: payload.sub },
      });

      if (!user) {
        console.warn(
          `WebSocket connection rejected: user not found (client: ${client.id})`,
        );
        client.disconnect();
        return;
      }

      // 14. Save the authenticated user info directly on the client socket connection.
      // This allows us to know who this socket belongs to for later events!
      client.data = {
        userId: user.id,
        role: user.role,
      };

      // 15. Put this socket connection into a specific room named after the user's ID.
      // Any updates targetting this user will be sent to this room.
      client.join(`user_${user.id}`);

      // 16. If this user is an admin, we also put them into the 'admins' room.
      // Admins get to listen to ALL task updates in real-time!
      if (user.role === 'ADMIN') {
        client.join('admins');
      }

      console.log(
        `WebSocket client connected: ${client.id} (user: ${user.name}, role: ${user.role})`,
      );
    } catch (err: any) {
      // 17. If token validation failed, disconnect the socket.
      console.error(
        `WebSocket connection auth error (client: ${client.id}):`,
        err.message,
      );
      client.disconnect();
    }
  }

  // 18. handleDisconnect runs automatically when a client closes their browser tab or goes offline.
  handleDisconnect(client: Socket) {
    console.log(`WebSocket client disconnected: ${client.id}`);
  }

  // 19. emitTaskUpdate is a helper method used by our TasksService to broadcast task updates.
  emitTaskUpdate(payload: {
    action: string;
    userId: string;
    taskId: string;
    task?: any;
  }) {
    // 20. We broadcast the update to the specific user's room.
    this.server.to(`user_${payload.userId}`).emit('task_update', payload);

    // 21. We also broadcast the update to the 'admins' room so admin dashboards sync automatically.
    this.server.to('admins').emit('task_update', payload);
  }
}
