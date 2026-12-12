import { jest } from '@jest/globals';
import { Test, TestingModule } from '@nestjs/testing';
import { CreateEventDto } from './dto/create-event.dto';
import { UpdateEventDto } from './dto/update-event.dto';
import { EventsService } from './events.service';
import {
  EVENT_READ_REPOSITORY,
  EVENT_WRITE_REPOSITORY,
  type EventReadRepository,
  type EventWriteRepository,
} from './ports/event-repository.port';
import {
  OUTBOX_WRITER,
  type OutboxWriterPort,
} from './ports/outbox-writer.port';
import {
  TRANSACTION_MANAGER,
  type TransactionContext,
  type TransactionManager,
} from './ports/transaction-manager.port';

describe('EventsService', () => {
  let service: EventsService;
  let eventWriteRepository: jest.Mocked<EventWriteRepository>;
  let outboxWriter: jest.Mocked<OutboxWriterPort>;

  const mockTx: TransactionContext = {};

  beforeEach(async () => {
    const transactionManager: TransactionManager = {
      runInTransaction: jest.fn((work) => work(mockTx)),
    };

    const eventReadRepository: jest.Mocked<EventReadRepository> = {
      findAll: jest.fn(),
      findById: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EventsService,
        { provide: TRANSACTION_MANAGER, useValue: transactionManager },
        { provide: EVENT_READ_REPOSITORY, useValue: eventReadRepository },
        {
          provide: EVENT_WRITE_REPOSITORY,
          useValue: {
            findByIdForUpdate: jest.fn(),
            create: jest.fn(),
            update: jest.fn(),
            delete: jest.fn(),
          },
        },
        {
          provide: OUTBOX_WRITER,
          useValue: {
            record: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get(EventsService);
    eventWriteRepository = module.get(EVENT_WRITE_REPOSITORY);
    outboxWriter = module.get(OUTBOX_WRITER);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('create', () => {
    it('should create an event successfully', async () => {
      const dto: CreateEventDto = {
        name: 'Concert',
        location: 'NYC',
        startsAt: '2026-12-01T00:00:00Z',
        capacity: 100,
      };
      const userId = 'user-123';

      const mockEvent = {
        id: 'event-123',
        name: 'Concert',
        description: null,
        location: 'NYC',
        startsAt: new Date('2026-12-01'),
        capacity: 100,
        createdBy: userId,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      eventWriteRepository.create.mockResolvedValue(mockEvent);

      const result = await service.create(dto, userId);

      expect(result).toEqual(mockEvent);
      expect(outboxWriter.record).toHaveBeenCalledWith(
        mockTx,
        'event.created',
        mockEvent.id,
        expect.objectContaining({ eventId: mockEvent.id }),
      );
    });
  });

  describe('update', () => {
    it('should update an event successfully', async () => {
      const eventId = 'event-123';
      const dto: UpdateEventDto = { name: 'Updated Concert' };
      const userId = 'user-123';

      const mockEvent = {
        id: 'event-123',
        name: 'Concert',
        description: null,
        location: 'NYC',
        startsAt: new Date('2026-12-01'),
        capacity: 100,
        createdBy: userId,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      eventWriteRepository.findByIdForUpdate.mockResolvedValue(mockEvent);
      eventWriteRepository.update.mockResolvedValue({
        ...mockEvent,
        name: 'Updated Concert',
      });

      const result = await service.update(eventId, dto, userId);

      expect(result.name).toBe('Updated Concert');
      expect(outboxWriter.record).toHaveBeenCalledWith(
        mockTx,
        'event.updated',
        eventId,
        expect.objectContaining({ name: 'Updated Concert' }),
      );
    });

    it('should reject update from non-owner', async () => {
      const eventId = 'event-123';
      const dto: UpdateEventDto = { name: 'Updated Concert' };
      const userId = 'user-456';

      eventWriteRepository.findByIdForUpdate.mockResolvedValue({
        id: 'event-123',
        name: 'Concert',
        description: null,
        location: 'NYC',
        startsAt: new Date('2026-12-01'),
        capacity: 100,
        createdBy: 'user-123',
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      await expect(service.update(eventId, dto, userId)).rejects.toThrow(
        'You can only modify your own events',
      );
    });
  });

  describe('remove', () => {
    it('should delete an event successfully', async () => {
      const eventId = 'event-123';
      const userId = 'user-123';

      eventWriteRepository.findByIdForUpdate.mockResolvedValue({
        id: 'event-123',
        name: 'Concert',
        description: null,
        location: 'NYC',
        startsAt: new Date('2026-12-01'),
        capacity: 100,
        createdBy: userId,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      const result = await service.remove(eventId, userId);

      expect(result.message).toBe('Event deleted successfully');
      expect(eventWriteRepository.delete).toHaveBeenCalledWith(mockTx, eventId);
      expect(outboxWriter.record).toHaveBeenCalledWith(
        mockTx,
        'event.deleted',
        eventId,
        { eventId },
      );
    });

    it('should reject delete from non-owner', async () => {
      const eventId = 'event-123';
      const userId = 'user-456';

      eventWriteRepository.findByIdForUpdate.mockResolvedValue({
        id: 'event-123',
        name: 'Concert',
        description: null,
        location: 'NYC',
        startsAt: new Date('2026-12-01'),
        capacity: 100,
        createdBy: 'user-123',
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      await expect(service.remove(eventId, userId)).rejects.toThrow(
        'You can only modify your own events',
      );
    });
  });
});
