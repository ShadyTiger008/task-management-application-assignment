import { 
  WebSocketGateway, 
  WebSocketServer, 
  OnGatewayConnection, 
  OnGatewayDisconnect 
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';

@WebSocketGateway({ cors: { origin: '*' } })
export class TasksGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server!: Server;

  constructor(
    private jwtService: JwtService,
    private configService: ConfigService,
    private prisma: PrismaService,
  ) {}

  async handleConnection(client: Socket) {
    try {
      // Get token from auth or query params
      const token = client.handshake.auth?.token || client.handshake.query?.token;
      
      if (!token) {
        console.warn(`WebSocket connection rejected: token missing (client: ${client.id})`);
        client.disconnect();
        return;
      }

      // Verify the JWT token
      const payload = this.jwtService.verify(token, {
        secret: this.configService.get<string>('JWT_SECRET'),
      });

      // Verify token exists in database (revoke check)
      const tokenExists = await this.prisma.userToken.findFirst({
        where: {
          userId: payload.sub,
          token,
        },
      });

      if (!tokenExists) {
        console.warn(`WebSocket connection rejected: token is revoked (client: ${client.id})`);
        client.disconnect();
        return;
      }

      // Fetch user to confirm existence and get role
      const user = await this.prisma.user.findUnique({
        where: { id: payload.sub },
      });

      if (!user) {
        console.warn(`WebSocket connection rejected: user not found (client: ${client.id})`);
        client.disconnect();
        return;
      }

      // Attach authenticated user information to client connection
      client.data = {
        userId: user.id,
        role: user.role,
      };

      // Join room for specific user task updates
      client.join(`user_${user.id}`);

      // If user is an Admin, join them to the admins room as well
      if (user.role === 'ADMIN') {
        client.join('admins');
      }

      console.log(`WebSocket client connected: ${client.id} (user: ${user.name}, role: ${user.role})`);
    } catch (err: any) {
      console.error(`WebSocket connection auth error (client: ${client.id}):`, err.message);
      client.disconnect();
    }
  }

  handleDisconnect(client: Socket) {
    console.log(`WebSocket client disconnected: ${client.id}`);
  }

  emitTaskUpdate(payload: { action: string; userId: string; taskId: string; task?: any }) {
    // 1. Emit to the room corresponding to the user who owns the task
    this.server.to(`user_${payload.userId}`).emit('task_update', payload);

    // 2. Emit to the admins room for real-time tracking
    this.server.to('admins').emit('task_update', payload);
  }
}
