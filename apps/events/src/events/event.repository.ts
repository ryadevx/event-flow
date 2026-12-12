import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import {
  DATABASE_CONNECTION,
  type DbTransaction,
  type DrizzleDb,
} from '../database/database.module';
import { events } from '../database/schema';
import type {
  EventReadRepository,
  EventRecord,
  EventWriteRepository,
} from './ports/event-repository.port';
import type { TransactionContext } from './ports/transaction-manager.port';

@Injectable()
export class EventRepository
  implements EventReadRepository, EventWriteRepository
{
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: DrizzleDb,
  ) {}

  async findAll(): Promise<EventRecord[]> {
    return this.db.select().from(events);
  }

  async findById(eventId: string): Promise<EventRecord | null> {
    const [event] = await this.db
      .select()
      .from(events)
      .where(eq(events.id, eventId))
      .limit(1);

    return event ?? null;
  }

  async findByIdForUpdate(
    txContext: TransactionContext,
    eventId: string,
  ): Promise<EventRecord | null> {
    const tx = txContext as DbTransaction;
    const [event] = await tx
      .select()
      .from(events)
      .where(eq(events.id, eventId))
      .for('update');

    return event ?? null;
  }

  async create(
    txContext: TransactionContext,
    data: {
      name: string;
      description?: string;
      location: string;
      startsAt: Date;
      capacity: number;
      createdBy: string;
    },
  ): Promise<EventRecord> {
    const tx = txContext as DbTransaction;
    const [event] = await tx.insert(events).values(data).returning();
    return event;
  }

  async update(
    txContext: TransactionContext,
    eventId: string,
    data: {
      name?: string;
      description?: string;
      location?: string;
      startsAt?: Date;
      capacity?: number;
      updatedAt: Date;
    },
  ): Promise<EventRecord> {
    const tx = txContext as DbTransaction;
    const [updatedEvent] = await tx
      .update(events)
      .set(data)
      .where(eq(events.id, eventId))
      .returning();

    return updatedEvent;
  }

  async delete(txContext: TransactionContext, eventId: string): Promise<void> {
    const tx = txContext as DbTransaction;
    await tx.delete(events).where(eq(events.id, eventId));
  }
}
