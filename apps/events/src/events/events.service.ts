import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { KafkaTopics } from '@event-ticketing/shared';
import { CreateEventDto } from './dto/create-event.dto';
import { UpdateEventDto } from './dto/update-event.dto';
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

@Injectable()
export class EventsService {
  constructor(
    @Inject(TRANSACTION_MANAGER)
    private readonly transactionManager: TransactionManager,
    @Inject(EVENT_READ_REPOSITORY)
    private readonly eventReadRepository: EventReadRepository,
    @Inject(EVENT_WRITE_REPOSITORY)
    private readonly eventWriteRepository: EventWriteRepository,
    @Inject(OUTBOX_WRITER)
    private readonly outboxWriter: OutboxWriterPort,
  ) {}

  async findAll() {
    return this.eventReadRepository.findAll();
  }

  async findOne(eventId: string) {
    const event = await this.eventReadRepository.findById(eventId);
    if (!event) {
      throw new NotFoundException('Event not found');
    }
    return event;
  }

  async create(dto: CreateEventDto, userId: string) {
    return this.transactionManager.runInTransaction(async (tx) => {
      const event = await this.eventWriteRepository.create(tx, {
        name: dto.name,
        description: dto.description,
        location: dto.location,
        startsAt: new Date(dto.startsAt),
        capacity: dto.capacity,
        createdBy: userId,
      });

      await this.outboxWriter.record(tx, KafkaTopics.EVENT_CREATED, event.id, {
        eventId: event.id,
        name: event.name,
        location: event.location,
        startsAt: event.startsAt,
        capacity: event.capacity,
        createdBy: event.createdBy,
      });

      return event;
    });
  }

  async update(
    eventId: string,
    dto: UpdateEventDto,
    userId: string,
    isAdmin = false,
  ) {
    return this.transactionManager.runInTransaction(async (tx) => {
      await this.findAuthorizedEventForUpdate(tx, eventId, userId, isAdmin);

      const updatedEvent = await this.eventWriteRepository.update(tx, eventId, {
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.description !== undefined && { description: dto.description }),
        ...(dto.location !== undefined && { location: dto.location }),
        ...(dto.startsAt !== undefined && { startsAt: new Date(dto.startsAt) }),
        ...(dto.capacity !== undefined && { capacity: dto.capacity }),
        updatedAt: new Date(),
      });

      await this.outboxWriter.record(
        tx,
        KafkaTopics.EVENT_UPDATED,
        updatedEvent.id,
        {
          eventId: updatedEvent.id,
          name: updatedEvent.name,
          description: updatedEvent.description,
          location: updatedEvent.location,
          startsAt: updatedEvent.startsAt,
          capacity: updatedEvent.capacity,
          createdBy: updatedEvent.createdBy,
        },
      );

      return updatedEvent;
    });
  }

  async remove(eventId: string, userId: string, isAdmin = false) {
    return this.transactionManager.runInTransaction(async (tx) => {
      await this.findAuthorizedEventForUpdate(tx, eventId, userId, isAdmin);

      await this.eventWriteRepository.delete(tx, eventId);

      await this.outboxWriter.record(tx, KafkaTopics.EVENT_DELETED, eventId, {
        eventId,
      });

      return { message: 'Event deleted successfully', eventId };
    });
  }

  private async findAuthorizedEventForUpdate(
    tx: TransactionContext,
    eventId: string,
    userId: string,
    isAdmin: boolean,
  ) {
    const existingEvent = await this.eventWriteRepository.findByIdForUpdate(
      tx,
      eventId,
    );

    if (!existingEvent) {
      throw new NotFoundException('Event not found');
    }

    if (!isAdmin && existingEvent.createdBy !== userId) {
      throw new ForbiddenException('You can only modify your own events');
    }

    return existingEvent;
  }
}
