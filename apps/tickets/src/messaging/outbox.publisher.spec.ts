import { jest } from '@jest/globals';
import { Test, TestingModule } from '@nestjs/testing';
import { DATABASE_CONNECTION } from '../database/database.module';
import { KafkaService } from './kafka.service';
import { OutboxPublisher } from './outbox.publisher';

describe('OutboxPublisher', () => {
  let publisher: OutboxPublisher;
  let kafkaService: KafkaService;
  let mockDb: { transaction: jest.Mock };
  let mockTxUpdate: jest.Mock;

  beforeEach(async () => {
    mockTxUpdate = jest.fn().mockReturnValue({
      set: jest.fn().mockReturnValue({
        where: jest.fn<() => Promise<void>>().mockResolvedValue(undefined),
      }),
    });

    mockDb = {
      transaction: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OutboxPublisher,
        {
          provide: DATABASE_CONNECTION,
          useValue: mockDb,
        },
        {
          provide: KafkaService,
          useValue: {
            publish: jest.fn<() => Promise<void>>().mockResolvedValue(undefined),
          },
        },
      ],
    }).compile();

    publisher = module.get<OutboxPublisher>(OutboxPublisher);
    kafkaService = module.get<KafkaService>(KafkaService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('publishPendingEvents', () => {
    it('should publish pending events and mark published_at after Kafka ack', async () => {
      const mockEvent = {
        id: 'event-123',
        type: 'ticket.purchased',
        aggregateId: 'ticket-123',
        payload: JSON.stringify({ ticketId: 'ticket-123', quantity: 2 }),
        createdAt: new Date(),
        publishedAt: null,
      };

      mockDb.transaction.mockImplementation(async (callback: any) =>
        callback({
          execute: jest
            .fn<() => Promise<{ rows: unknown[] }>>()
            .mockResolvedValue({ rows: [mockEvent] }),
          update: mockTxUpdate,
        }),
      );

      await (publisher as any).publishPendingEvents();

      expect(kafkaService.publish).toHaveBeenCalledWith(
        'ticket.purchased',
        expect.objectContaining({
          id: 'event-123',
          aggregateId: 'ticket-123',
        }),
        'ticket-123',
      );
      expect(mockTxUpdate).toHaveBeenCalledTimes(1);
    });

    it('should skip execution when already publishing', async () => {
      (publisher as any).isPublishing = true;

      await (publisher as any).publishPendingEvents();

      expect(mockDb.transaction).not.toHaveBeenCalled();
    });

    it('should NOT mark published_at when Kafka publish fails', async () => {
      const mockEvent = {
        id: 'event-123',
        type: 'ticket.purchased',
        aggregateId: 'ticket-123',
        payload: JSON.stringify({ ticketId: 'ticket-123', quantity: 2 }),
        createdAt: new Date(),
        publishedAt: null,
      };

      mockDb.transaction.mockImplementation(async (callback: any) =>
        callback({
          execute: jest
            .fn<() => Promise<{ rows: unknown[] }>>()
            .mockResolvedValue({ rows: [mockEvent] }),
          update: mockTxUpdate,
        }),
      );

      (kafkaService.publish as jest.Mock).mockRejectedValue(
        new Error('Kafka unavailable') as never,
      );

      await (publisher as any).publishPendingEvents();

      expect(mockTxUpdate).not.toHaveBeenCalled();
    });
  });
});
