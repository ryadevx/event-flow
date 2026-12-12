import { Injectable } from '@nestjs/common';
import { and, eq, gte, gt, isNull, sql } from 'drizzle-orm';
import type { DbTransaction } from '../database/database.module';
import { events } from '../database/schema';
import type {
  EventInventoryRecord,
  EventProjectionStore,
  EventStockReserver,
} from './ports/event-inventory.port';
import type { TransactionContext } from './ports/transaction-manager.port';

@Injectable()
export class EventInventoryRepository
  implements EventStockReserver, EventProjectionStore
{
  async tryReserve(
    txContext: TransactionContext,
    eventId: string,
    quantity: number,
  ): Promise<EventInventoryRecord | null> {
    const tx = txContext as DbTransaction;
    const [updatedEvent] = await tx
      .update(events)
      .set({
        availableTickets: sql`${events.availableTickets} - ${quantity}`,
        soldTickets: sql`${events.soldTickets} + ${quantity}`,
      })
      .where(
        and(
          eq(events.id, eventId),
          gte(events.availableTickets, quantity),
          gt(events.startsAt, new Date()),
          isNull(events.deletedAt),
        ),
      )
      .returning();

    return updatedEvent ?? null;
  }

  async findById(
    txContext: TransactionContext,
    eventId: string,
  ): Promise<EventInventoryRecord | null> {
    const tx = txContext as DbTransaction;
    const [event] = await tx
      .select()
      .from(events)
      .where(eq(events.id, eventId))
      .limit(1);

    return event ?? null;
  }

  async findActiveByIdForUpdate(
    txContext: TransactionContext,
    eventId: string,
  ): Promise<EventInventoryRecord | null> {
    const tx = txContext as DbTransaction;
    const [event] = await tx
      .select()
      .from(events)
      .where(and(eq(events.id, eventId), isNull(events.deletedAt)))
      .for('update');

    return event ?? null;
  }

  async createIfMissing(
    txContext: TransactionContext,
    data: {
      id: string;
      name: string;
      capacity: number;
      availableTickets: number;
      startsAt: Date;
    },
  ): Promise<void> {
    const tx = txContext as DbTransaction;
    await tx
      .insert(events)
      .values(data)
      .onConflictDoNothing({ target: events.id });
  }

  async updateProjection(
    txContext: TransactionContext,
    eventId: string,
    data: {
      name: string;
      capacity: number;
      availableTickets: number;
      startsAt: Date;
    },
  ): Promise<void> {
    const tx = txContext as DbTransaction;
    await tx.update(events).set(data).where(eq(events.id, eventId));
  }

  async softDelete(txContext: TransactionContext, eventId: string): Promise<void> {
    const tx = txContext as DbTransaction;
    await tx
      .update(events)
      .set({ deletedAt: new Date() })
      .where(eq(events.id, eventId));
  }

  async hardDelete(txContext: TransactionContext, eventId: string): Promise<void> {
    const tx = txContext as DbTransaction;
    await tx.delete(events).where(eq(events.id, eventId));
  }
}
