import { Inject, Injectable } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import {
  DATABASE_CONNECTION,
  type DbTransaction,
  type DrizzleDb,
} from '../database/database.module';
import { tickets } from '../database/schema';
import type {
  TicketRecord,
  TicketRepositoryPort,
} from './ports/ticket-repository.port';
import type { TransactionContext } from './ports/transaction-manager.port';

@Injectable()
export class TicketRepository implements TicketRepositoryPort {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: DrizzleDb,
  ) {}

  async findByUserId(userId: string): Promise<TicketRecord[]> {
    return this.db.select().from(tickets).where(eq(tickets.userId, userId));
  }

  async findById(
    txContext: TransactionContext,
    ticketId: string,
  ): Promise<TicketRecord | null> {
    const tx = txContext as DbTransaction;
    const [ticket] = await tx
      .select()
      .from(tickets)
      .where(eq(tickets.id, ticketId))
      .limit(1);

    return ticket ?? null;
  }

  async countByEventId(
    txContext: TransactionContext,
    eventId: string,
  ): Promise<number> {
    const tx = txContext as DbTransaction;
    const [row] = await tx
      .select({ count: sql<number>`count(*)` })
      .from(tickets)
      .where(eq(tickets.eventId, eventId));

    return Number(row?.count ?? 0);
  }

  async create(
    txContext: TransactionContext,
    data: { eventId: string; userId: string; quantity: number },
  ): Promise<TicketRecord> {
    const tx = txContext as DbTransaction;
    const [ticket] = await tx.insert(tickets).values(data).returning();
    return ticket;
  }
}
