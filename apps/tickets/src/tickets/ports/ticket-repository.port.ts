import type { TransactionContext } from './transaction-manager.port';

export const TICKET_REPOSITORY = Symbol('TICKET_REPOSITORY');

export interface TicketRecord {
  id: string;
  eventId: string;
  userId: string;
  quantity: number;
  createdAt: Date;
}

export interface TicketRepositoryPort {
  findByUserId(userId: string): Promise<TicketRecord[]>;
  findById(
    tx: TransactionContext,
    ticketId: string,
  ): Promise<TicketRecord | null>;
  countByEventId(tx: TransactionContext, eventId: string): Promise<number>;
  create(
    tx: TransactionContext,
    data: { eventId: string; userId: string; quantity: number },
  ): Promise<TicketRecord>;
}
