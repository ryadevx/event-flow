import { Inject, Injectable } from '@nestjs/common';
import {
  EVENT_PROJECTION_STORE,
  type EventProjectionStore,
} from './ports/event-inventory.port';
import {
  TICKET_REPOSITORY,
  type TicketRepositoryPort,
} from './ports/ticket-repository.port';
import type { TransactionContext } from './ports/transaction-manager.port';

@Injectable()
export class EventProjectionService {
  constructor(
    @Inject(EVENT_PROJECTION_STORE)
    private readonly eventProjectionStore: EventProjectionStore,
    @Inject(TICKET_REPOSITORY)
    private readonly ticketRepository: TicketRepositoryPort,
  ) {}

  async syncCreated(
    tx: TransactionContext,
    event: {
      eventId: string;
      name: string;
      capacity: number;
      startsAt: string;
    },
  ): Promise<void> {
    const capacity = Number(event.capacity);
    await this.eventProjectionStore.createIfMissing(tx, {
      id: event.eventId,
      name: event.name,
      capacity,
      availableTickets: capacity,
      startsAt: new Date(event.startsAt),
    });
  }

  async syncUpdated(
    tx: TransactionContext,
    event: {
      eventId: string;
      name: string;
      capacity: number;
      startsAt: string;
    },
  ): Promise<void> {
    const existingEvent =
      await this.eventProjectionStore.findActiveByIdForUpdate(
        tx,
        event.eventId,
      );

    if (!existingEvent) {
      return;
    }

    const newCapacity = Number(event.capacity);
    const soldTickets = Number(existingEvent.soldTickets);
    const newAvailableTickets = Math.max(0, newCapacity - soldTickets);

    await this.eventProjectionStore.updateProjection(tx, event.eventId, {
      name: event.name,
      capacity: newCapacity,
      availableTickets: newAvailableTickets,
      startsAt: new Date(event.startsAt),
    });
  }

  async syncDeleted(tx: TransactionContext, eventId: string): Promise<void> {
    const ticketCount = await this.ticketRepository.countByEventId(tx, eventId);

    if (ticketCount > 0) {
      await this.eventProjectionStore.softDelete(tx, eventId);
    } else {
      await this.eventProjectionStore.hardDelete(tx, eventId);
    }
  }
}
