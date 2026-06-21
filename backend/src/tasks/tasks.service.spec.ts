import { Test, TestingModule } from '@nestjs/testing';
import { TasksService } from './tasks.service';
import { PrismaService } from '../prisma/prisma.service';
import { ConfigService } from '@nestjs/config';
import { CloudinaryService } from '../cloudinary/cloudinary.service';
import { NotFoundException } from '@nestjs/common';
import { TaskStatus, TaskPriority } from '@prisma/client';

describe('TasksService', () => {
  let service: TasksService;
  let prisma: PrismaService;

  const mockPrismaService = {
    task: {
      create: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      count: jest.fn(),
      findMany: jest.fn(),
    },
    activityLog: {
      create: jest.fn(),
      findMany: jest.fn(),
    },
    attachment: {
      create: jest.fn(),
      findFirst: jest.fn(),
      delete: jest.fn(),
      findMany: jest.fn(),
    },
  };

  const mockConfigService = {
    get: jest.fn(),
  };

  const mockCloudinaryService = {
    uploadFile: jest.fn(),
    deleteFile: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TasksService,
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: ConfigService, useValue: mockConfigService },
        { provide: CloudinaryService, useValue: mockCloudinaryService },
      ],
    }).compile();

    service = module.get<TasksService>(TasksService);
    prisma = module.get<PrismaService>(PrismaService);

    jest.clearAllMocks();
  });

  describe('create', () => {
    it('should successfully create a task and log the activity', async () => {
      const userId = 'user-1';
      const dto = {
        title: 'Test Task',
        description: 'Test Description',
        status: TaskStatus.PENDING,
        priority: TaskPriority.MEDIUM,
        dueDate: new Date(),
      };

      const createdTask = {
        id: 'task-1',
        ...dto,
        userId,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockPrismaService.task.create.mockResolvedValue(createdTask);
      mockPrismaService.activityLog.create.mockResolvedValue({});

      const result = await service.create(userId, dto);

      expect(prisma.task.create).toHaveBeenCalledWith({
        data: {
          title: dto.title,
          description: dto.description,
          status: dto.status,
          priority: dto.priority,
          dueDate: dto.dueDate,
          userId,
        },
      });
      expect(prisma.activityLog.create).toHaveBeenCalled();
      expect(result).toEqual(createdTask);
    });
  });

  describe('findOne', () => {
    it('should return the task if it exists and belongs to the user', async () => {
      const userId = 'user-1';
      const taskId = 'task-1';
      const task = {
        id: taskId,
        title: 'Test Task',
        userId,
        attachments: [],
      };

      mockPrismaService.task.findFirst.mockResolvedValue(task);

      const result = await service.findOne(userId, taskId);

      expect(prisma.task.findFirst).toHaveBeenCalledWith({
        where: { id: taskId, userId },
        include: { attachments: true },
      });
      expect(result).toEqual(task);
    });

    it('should throw NotFoundException if the task does not exist or does not belong to the user', async () => {
      const userId = 'user-1';
      const taskId = 'task-1';

      mockPrismaService.task.findFirst.mockResolvedValue(null);

      await expect(service.findOne(userId, taskId)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('update', () => {
    it('should update task details and log the changes', async () => {
      const userId = 'user-1';
      const taskId = 'task-1';
      const existingTask = {
        id: taskId,
        title: 'Old Title',
        description: 'Old Description',
        status: TaskStatus.PENDING,
        priority: TaskPriority.MEDIUM,
        dueDate: null,
        userId,
        attachments: [],
      };

      const dto = {
        title: 'New Title',
        status: TaskStatus.IN_PROGRESS,
      };

      const updatedTask = {
        ...existingTask,
        ...dto,
      };

      mockPrismaService.task.findFirst.mockResolvedValue(existingTask);
      mockPrismaService.task.update.mockResolvedValue(updatedTask);
      mockPrismaService.activityLog.create.mockResolvedValue({});

      const result = await service.update(userId, taskId, dto);

      expect(prisma.task.update).toHaveBeenCalledWith({
        where: { id: taskId },
        data: {
          title: dto.title,
          description: undefined,
          status: dto.status,
          priority: undefined,
          dueDate: undefined,
        },
      });
      expect(prisma.activityLog.create).toHaveBeenCalled();
      expect(result.title).toBe('New Title');
      expect(result.status).toBe(TaskStatus.IN_PROGRESS);
    });
  });

  describe('remove', () => {
    it('should delete the task and log the deletion', async () => {
      const userId = 'user-1';
      const taskId = 'task-1';
      const existingTask = {
        id: taskId,
        title: 'To Be Deleted',
        userId,
        attachments: [],
      };

      mockPrismaService.task.findFirst.mockResolvedValue(existingTask);
      mockPrismaService.task.delete.mockResolvedValue(existingTask);
      mockPrismaService.activityLog.create.mockResolvedValue({});

      const result = await service.remove(userId, taskId);

      expect(prisma.task.delete).toHaveBeenCalledWith({
        where: { id: taskId },
      });
      expect(prisma.activityLog.create).toHaveBeenCalled();
      expect(result).toEqual({ message: 'Task deleted successfully' });
    });
  });
});
