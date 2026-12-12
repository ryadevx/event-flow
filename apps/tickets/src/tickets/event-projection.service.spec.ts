import { jest } from '@jest/globals';
import { Test, TestingModule } from '@nestjs/testing';
import { EventProjectionService } from './event-projection.service';
import {
  EVENT_PROJECTION_STORE,
  type EventProjectionStore,
} from './ports/event-inventory.port';
import {
  TICKET_REPOSITORY,
  type TicketRepositoryPort,
} from './ports/ticket-repository.port';
import type { TransactionContext } from './ports/transaction-manager.port';

describe('EventProjectionService', () => {
  let service: EventProjectionService;
  let eventProjectionStore: jest.Mocked<EventProjectionStore>;
  let ticketRepository: jest.Mocked<TicketRepositoryPort>;

  const mockTx: TransactionContext = {};

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EventProjectionService,
        {
          provide: EVENT_PROJECTION_STORE,
          useValue: {
            findActiveByIdForUpdate: jest.fn(),
            createIfMissing: jest.fn(),
            updateProjection: jest.fn(),
            softDelete: jest.fn(),
            hardDelete: jest.fn(),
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
      ],
    }).compile();

    service = module.get(EventProjectionService);
    eventProjectionStore = module.get(EVENT_PROJECTION_STORE);
    ticketRepository = module.get(TICKET_REPOSITORY);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('syncCreated', () => {
    it('should create event projection with full availableTickets', async () => {
      await service.syncCreated(mockTx, {
        eventId: 'evt-1',
        name: 'Rock Show',
        capacity: 150,
        startsAt: '2026-12-20T20:00:00Z',
      });

      expect(eventProjectionStore.createIfMissing).toHaveBeenCalledWith(
        mockTx,
        {
          id: 'evt-1',
          name: 'Rock Show',
          capacity: 150,
          availableTickets: 150,
          startsAt: new Date('2026-12-20T20:00:00Z'),
        },
      );
    });
  });

  describe('syncUpdated', () => {
    it('should recalculate availableTickets based on soldTickets', async () => {
      eventProjectionStore.findActiveByIdForUpdate.mockResolvedValue({
        id: 'evt-1',
        name: 'Old',
        capacity: 100,
        availableTickets: 60,
        soldTickets: 40,
        startsAt: new Date('2026-12-20T20:00:00Z'),
        createdAt: new Date(),
        deletedAt: null,
      });

      await service.syncUpdated(mockTx, {
        eventId: 'evt-1',
        name: 'New',
        capacity: 120,
        startsAt: '2026-12-21T20:00:00Z',
      });

      expect(eventProjectionStore.updateProjection).toHaveBeenCalledWith(
        mockTx,
        'evt-1',
        {
          name: 'New',
          capacity: 120,
          availableTickets: 80,
          startsAt: new Date('2026-12-21T20:00:00Z'),
        },
      );
    });

    it('should clamp availableTickets to 0 when capacity drops below soldTickets', async () => {
      eventProjectionStore.findActiveByIdForUpdate.mockResolvedValue({
        id: 'evt-1',
        name: 'Old',
        capacity: 100,
        availableTickets: 10,
        soldTickets: 90,
        startsAt: new Date('2026-12-20T20:00:00Z'),
        createdAt: new Date(),
        deletedAt: null,
      });

      await service.syncUpdated(mockTx, {
        eventId: 'evt-1',
        name: 'Shrunk',
        capacity: 50,
        startsAt: '2026-12-21T20:00:00Z',
      });

      expect(eventProjectionStore.updateProjection).toHaveBeenCalledWith(
        mockTx,
        'evt-1',
        expect.objectContaining({ availableTickets: 0 }),
      );
    });

    it('should do nothing if event is missing or deleted', async () => {
      eventProjectionStore.findActiveByIdForUpdate.mockResolvedValue(null);

      await service.syncUpdated(mockTx, {
        eventId: 'evt-missing',
        name: 'Nope',
        capacity: 100,
        startsAt: '2026-12-21T20:00:00Z',
      });

      expect(eventProjectionStore.updateProjection).not.toHaveBeenCalled();
    });
  });

  describe('syncDeleted', () => {
    it('should soft delete when tickets already exist for the event', async () => {
      ticketRepository.countByEventId.mockResolvedValue(3);

      await service.syncDeleted(mockTx, 'evt-1');

      expect(eventProjectionStore.softDelete).toHaveBeenCalledWith(
        mockTx,
        'evt-1',
      );
      expect(eventProjectionStore.hardDelete).not.toHaveBeenCalled();
    });

    it('should hard delete when no tickets exist for the event', async () => {
      ticketRepository.countByEventId.mockResolvedValue(0);

      await service.syncDeleted(mockTx, 'evt-1');

      expect(eventProjectionStore.hardDelete).toHaveBeenCalledWith(
        mockTx,
        'evt-1',
      );
      expect(eventProjectionStore.softDelete).not.toHaveBeenCalled();
    });
  });
});
