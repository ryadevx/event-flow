import type { TransactionContext } from './transaction-manager.port';

export const EVENT_READ_REPOSITORY = Symbol('EVENT_READ_REPOSITORY');
export const EVENT_WRITE_REPOSITORY = Symbol('EVENT_WRITE_REPOSITORY');

export interface EventRecord {
  id: string;
  name: string;
  description: string | null;
  location: string;
  startsAt: Date;
  capacity: number;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface EventReadRepository {
  findAll(): Promise<EventRecord[]>;
  findById(eventId: string): Promise<EventRecord | null>;
}

export interface EventWriteRepository {
  findByIdForUpdate(
    tx: TransactionContext,
    eventId: string,
  ): Promise<EventRecord | null>;

  create(
    tx: TransactionContext,
    data: {
      name: string;
      description?: string;
      location: string;
      startsAt: Date;
      capacity: number;
      createdBy: string;
    },
  ): Promise<EventRecord>;

  update(
    tx: TransactionContext,
    eventId: string,
    data: {
      name?: string;
      description?: string;
      location?: string;
      startsAt?: Date;
      capacity?: number;
      updatedAt: Date;
    },
  ): Promise<EventRecord>;

  delete(tx: TransactionContext, eventId: string): Promise<void>;
}
