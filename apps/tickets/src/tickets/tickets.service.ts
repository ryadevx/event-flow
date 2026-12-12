import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { KafkaTopics } from '@event-ticketing/shared';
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

@Injectable()
export class TicketsService {
  constructor(
    @Inject(TRANSACTION_MANAGER)
    private readonly transactionManager: TransactionManager,
    @Inject(IDEMPOTENCY_STORE)
    private readonly idempotencyStore: IdempotencyPort,
    @Inject(EVENT_STOCK_RESERVER)
    private readonly eventStockReserver: EventStockReserver,
    @Inject(TICKET_REPOSITORY)
    private readonly ticketRepository: TicketRepositoryPort,
    @Inject(OUTBOX_WRITER)
    private readonly outboxWriter: OutboxWriterPort,
  ) {}

  async findMyTickets(userId: string) {
    return this.ticketRepository.findByUserId(userId);
  }

  async purchase(
    dto: PurchaseTicketDto,
    userId: string,
    idempotencyKey: string,
  ) {
    return this.transactionManager.runInTransaction(async (tx) => {
      const claimResult = await this.idempotencyStore.claim(
        tx,
        idempotencyKey,
        userId,
        { eventId: dto.eventId, quantity: dto.quantity },
      );

      if (claimResult.status === 'completed') {
        const existingTicket = await this.ticketRepository.findById(
          tx,
          claimResult.ticketId,
        );
        if (existingTicket) {
          return existingTicket;
        }
        throw new ConflictException(
          'Idempotency key already used with different payload',
        );
      }

      const reservedEvent = await this.eventStockReserver.tryReserve(
        tx,
        dto.eventId,
        dto.quantity,
      );

      if (!reservedEvent) {
        await this.throwReservationFailure(tx, dto.eventId);
      }

      const ticket = await this.ticketRepository.create(tx, {
        eventId: dto.eventId,
        userId,
        quantity: dto.quantity,
      });

      await this.outboxWriter.record(
        tx,
        KafkaTopics.TICKET_PURCHASED,
        ticket.id,
        {
          ticketId: ticket.id,
          eventId: ticket.eventId,
          userId: ticket.userId,
          quantity: ticket.quantity,
        },
      );

      await this.idempotencyStore.attachTicket(
        tx,
        idempotencyKey,
        userId,
        ticket.id,
      );

      return ticket;
    });
  }

  private async throwReservationFailure(
    tx: TransactionContext,
    eventId: string,
  ): Promise<never> {
    const event = await this.eventStockReserver.findById(tx, eventId);

    if (!event || event.deletedAt) {
      throw new NotFoundException('Event not found');
    }

    if (event.startsAt <= new Date()) {
      throw new BadRequestException('Event has already started');
    }

    throw new BadRequestException('Not enough tickets available');
  }
}
