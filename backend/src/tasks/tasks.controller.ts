// 1. We import controllers, HTTP methods (Get, Post, Patch, Delete), parameters, guards, pipes, and file helpers from NestJS.
import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
  UseGuards,
  UsePipes,
  HttpCode,
  HttpStatus,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { TasksService } from './tasks.service';
import {
  CreateTaskSchema,
  CreateTaskDto,
  UpdateTaskSchema,
  UpdateTaskDto,
  GetTasksQuerySchema,
  GetTasksQueryDto,
  GenerateDescriptionSchema,
  GenerateDescriptionDto,
} from './tasks.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';

// 2. All endpoints in this class start with '/tasks' and are guarded by the JwtAuthGuard bouncer (only logged-in users allowed!).
@Controller('tasks')
@UseGuards(JwtAuthGuard)
export class TasksController {
  // 3. We hire our TasksService chef to manage database updates.
  constructor(private readonly tasksService: TasksService) {}

  // 4. POST /tasks: Creates a new task.
  @Post()
  // Validate that the request body conforms to the CreateTaskSchema rules.
  @UsePipes(new ZodValidationPipe(CreateTaskSchema))
  async create(@CurrentUser() user: any, @Body() createTaskDto: CreateTaskDto) {
    // Pass the user's ID along to assign ownership.
    return this.tasksService.create(user.id, createTaskDto);
  }

  // 5. POST /tasks/generate-description: Requests Gemini AI to generate a detailed description based on task title.
  @Post('generate-description')
  @HttpCode(HttpStatus.OK)
  @UsePipes(new ZodValidationPipe(GenerateDescriptionSchema))
  async generateDescription(@Body() dto: GenerateDescriptionDto) {
    return this.tasksService.generateDescription(dto.title);
  }

  // 6. GET /tasks: Lists all tasks belonging to the current user (with filtering and pagination).
  @Get()
  async findAll(@CurrentUser() user: any, @Query() query: any) {
    // 7. We validate and parse the query parameters (e.g. page number, search keywords) manually.
    // This allows us to convert string query parameters into proper types (like converting page "2" into number 2).
    const parsedQuery = GetTasksQuerySchema.parse(query);
    return this.tasksService.findAll(user.id, parsedQuery);
  }

  // 8. GET /tasks/admin/all: Admin-only route to see tasks of all users.
  @Get('admin/all')
  @UseGuards(RolesGuard) // In addition to JwtAuthGuard, check role permissions using RolesGuard.
  @Roles('ADMIN') // Only users with 'ADMIN' role can pass.
  async findAllAdmin(@Query() query: any) {
    const parsedQuery = GetTasksQuerySchema.parse(query);
    return this.tasksService.findAllAdmin(parsedQuery);
  }

  // 9. GET /tasks/admin/activity: Admin-only route to view the activity log of all tasks across the application.
  @Get('admin/activity')
  @UseGuards(RolesGuard)
  @Roles('ADMIN')
  async findAdminActivity() {
    return this.tasksService.findAdminActivity();
  }

  // 10. GET /tasks/:id/activity: View the list of updates, status changes, and history for a specific task.
  @Get(':id/activity')
  async findTaskActivity(@CurrentUser() user: any, @Param('id') id: string) {
    // Regular users can only see logs for their own tasks, but ADMINs can see any task logs.
    return this.tasksService.findTaskActivity(user.id, id, user.role);
  }

  // 11. GET /tasks/:id: Fetch details for a specific task by its ID.
  @Get(':id')
  async findOne(@CurrentUser() user: any, @Param('id') id: string) {
    return this.tasksService.findOne(user.id, id, user.role);
  }

  // 12. PATCH /tasks/:id: Update details of a specific task.
  @Patch(':id')
  async update(
    @CurrentUser() user: any,
    @Param('id') id: string,
    // Validate the partial updates sent in the body.
    @Body(new ZodValidationPipe(UpdateTaskSchema)) updateTaskDto: UpdateTaskDto,
  ) {
    return this.tasksService.update(user.id, id, updateTaskDto, user.role);
  }

  // 13. DELETE /tasks/:id: Remove a specific task.
  @Delete(':id')
  async remove(@CurrentUser() user: any, @Param('id') id: string) {
    return this.tasksService.remove(user.id, id, user.role);
  }

  // 14. POST /tasks/:id/attachments: Upload an attachment file for a specific task.
  @Post(':id/attachments')
  // We use FileInterceptor to intercept a file field named 'file' from multipart form data.
  @UseInterceptors(FileInterceptor('file'))
  async uploadAttachment(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File, // Grab the uploaded file.
  ) {
    if (!file) {
      throw new BadRequestException('No file uploaded');
    }
    return this.tasksService.uploadAttachment(user.id, id, file, user.role);
  }

  // 15. DELETE /tasks/:id/attachments/:attachmentId: Delete a specific file attachment.
  @Delete(':id/attachments/:attachmentId')
  async deleteAttachment(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Param('attachmentId') attachmentId: string,
  ) {
    return this.tasksService.deleteAttachment(
      user.id,
      id,
      attachmentId,
      user.role,
    );
  }
}
