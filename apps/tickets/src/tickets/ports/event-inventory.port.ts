import type { TransactionContext } from './transaction-manager.port';

export const EVENT_STOCK_RESERVER = Symbol('EVENT_STOCK_RESERVER');
export const EVENT_PROJECTION_STORE = Symbol('EVENT_PROJECTION_STORE');

export interface EventInventoryRecord {
  id: string;
  name: string;
  capacity: number;
  availableTickets: number;
  soldTickets: number;
  startsAt: Date;
  createdAt: Date;
  deletedAt: Date | null;
}

export interface EventStockReserver {
  tryReserve(
    tx: TransactionContext,
    eventId: string,
    quantity: number,
  ): Promise<EventInventoryRecord | null>;

  findById(
    tx: TransactionContext,
    eventId: string,
  ): Promise<EventInventoryRecord | null>;
}

export interface EventProjectionStore {
  findActiveByIdForUpdate(
    tx: TransactionContext,
    eventId: string,
  ): Promise<EventInventoryRecord | null>;

  createIfMissing(
    tx: TransactionContext,
    data: {
      id: string;
      name: string;
      capacity: number;
      availableTickets: number;
      startsAt: Date;
    },
  ): Promise<void>;

  updateProjection(
    tx: TransactionContext,
    eventId: string,
    data: {
      name: string;
      capacity: number;
      availableTickets: number;
      startsAt: Date;
    },
  ): Promise<void>;

  softDelete(tx: TransactionContext, eventId: string): Promise<void>;
  hardDelete(tx: TransactionContext, eventId: string): Promise<void>;
}
