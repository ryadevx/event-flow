import { jest } from '@jest/globals';
import { Test, TestingModule } from '@nestjs/testing';
import { PurchaseTicketDto } from './dto/purchase-ticket.dto';
import {
  EVENT_STOCK_RESERVER,
  type EventStockReserver,
} from './ports/event-inventory.port';
import {
  IDEMPOTENCY_STORE,
  type IdempotencyPort,
} from './ports/idempotency.port';
import {
  OUTBOX_WRITER,
  type OutboxWriterPort,
} from './ports/outbox-writer.port';
import {
  TICKET_REPOSITORY,
  type TicketRepositoryPort,
} from './ports/ticket-repository.port';
import {
  TRANSACTION_MANAGER,
  type TransactionContext,
  type TransactionManager,
} from './ports/transaction-manager.port';
import { TicketsService } from './tickets.service';

describe('TicketsService', () => {
  let service: TicketsService;
  let idempotencyStore: jest.Mocked<IdempotencyPort>;
  let eventStockReserver: jest.Mocked<EventStockReserver>;
  let ticketRepository: jest.Mocked<TicketRepositoryPort>;
  let outboxWriter: jest.Mocked<OutboxWriterPort>;

  const mockTx: TransactionContext = {};

  beforeEach(async () => {
    const transactionManager: TransactionManager = {
      runInTransaction: jest.fn((work) => work(mockTx)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TicketsService,
        { provide: TRANSACTION_MANAGER, useValue: transactionManager },
        {
          provide: IDEMPOTENCY_STORE,
          useValue: {
            claim: jest.fn(),
            attachTicket: jest.fn(),
          },
        },
        {
          provide: EVENT_STOCK_RESERVER,
          useValue: {
            tryReserve: jest.fn(),
            findById: jest.fn(),
          },
        },
        {
          provide: TICKET_REPOSITORY,
          useValue: {
            findByUserId: jest.fn(),
            findById: jest.fn(),
            countByEventId: jest.fn(),
            create: jest.fn(),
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

    service = module.get(TicketsService);
    idempotencyStore = module.get(IDEMPOTENCY_STORE);
    eventStockReserver = module.get(EVENT_STOCK_RESERVER);
    ticketRepository = module.get(TICKET_REPOSITORY);
    outboxWriter = module.get(OUTBOX_WRITER);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('purchase', () => {
    const dto: PurchaseTicketDto = { eventId: 'event-123', quantity: 2 };
    const userId = 'user-123';
    const idempotencyKey = 'key-123';

    const mockEvent = {
      id: 'event-123',
      name: 'Concert',
      capacity: 100,
      availableTickets: 100,
      soldTickets: 0,
      startsAt: new Date('2026-12-31'),
      createdAt: new Date(),
      deletedAt: null,
    };

    const mockTicket = {
      id: 'ticket-123',
      eventId: 'event-123',
      userId: 'user-123',
      quantity: 2,
      createdAt: new Date(),
    };

    it('should purchase tickets successfully', async () => {
      idempotencyStore.claim.mockResolvedValue({
        status: 'claimed',
        payloadHash: 'hash',
      });
      eventStockReserver.tryReserve.mockResolvedValue({
        ...mockEvent,
        availableTickets: 98,
        soldTickets: 2,
      });
      ticketRepository.create.mockResolvedValue(mockTicket);

      const result = await service.purchase(dto, userId, idempotencyKey);

      expect(result).toEqual(mockTicket);
      expect(outboxWriter.record).toHaveBeenCalledWith(
        mockTx,
        'ticket.purchased',
        mockTicket.id,
        {
          ticketId: mockTicket.id,
          eventId: mockTicket.eventId,
          userId: mockTicket.userId,
          quantity: mockTicket.quantity,
        },
      );
      expect(idempotencyStore.attachTicket).toHaveBeenCalledWith(
        mockTx,
        idempotencyKey,
        userId,
        mockTicket.id,
      );
    });

    it('should return same ticket for duplicate idempotency key', async () => {
      idempotencyStore.claim.mockResolvedValue({
        status: 'completed',
        ticketId: 'ticket-123',
      });
      ticketRepository.findById.mockResolvedValue(mockTicket);

      const result = await service.purchase(dto, userId, idempotencyKey);

      expect(result).toEqual(mockTicket);
      expect(eventStockReserver.tryReserve).not.toHaveBeenCalled();
    });

    it('should reject purchase when not enough tickets', async () => {
      idempotencyStore.claim.mockResolvedValue({
        status: 'claimed',
        payloadHash: 'hash',
      });
      eventStockReserver.tryReserve.mockResolvedValue(null);
      eventStockReserver.findById.mockResolvedValue({
        ...mockEvent,
        availableTickets: 1,
      });

      await expect(
        service.purchase(dto, userId, idempotencyKey),
      ).rejects.toThrow('Not enough tickets available');
    });

    it('should reject purchase for expired event', async () => {
      idempotencyStore.claim.mockResolvedValue({
        status: 'claimed',
        payloadHash: 'hash',
      });
      eventStockReserver.tryReserve.mockResolvedValue(null);
      eventStockReserver.findById.mockResolvedValue({
        ...mockEvent,
        startsAt: new Date('2020-01-01'),
      });

      await expect(
        service.purchase(dto, userId, idempotencyKey),
      ).rejects.toThrow('Event has already started');
    });

    it('should reject purchase for non-existent event', async () => {
      idempotencyStore.claim.mockResolvedValue({
        status: 'claimed',
        payloadHash: 'hash',
      });
      eventStockReserver.tryReserve.mockResolvedValue(null);
      eventStockReserver.findById.mockResolvedValue(null);

      await expect(
        service.purchase(dto, userId, idempotencyKey),
      ).rejects.toThrow('Event not found');
    });

    it('should reject purchase for soft-deleted event', async () => {
      idempotencyStore.claim.mockResolvedValue({
        status: 'claimed',
        payloadHash: 'hash',
      });
      eventStockReserver.tryReserve.mockResolvedValue(null);
      eventStockReserver.findById.mockResolvedValue({
        ...mockEvent,
        deletedAt: new Date(),
      });

      await expect(
        service.purchase(dto, userId, idempotencyKey),
      ).rejects.toThrow('Event not found');
    });
  });
});
