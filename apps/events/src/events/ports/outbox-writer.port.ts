import type { TransactionContext } from './transaction-manager.port';

export const OUTBOX_WRITER = Symbol('OUTBOX_WRITER');

export interface OutboxWriterPort {
  record(
    tx: TransactionContext,
    type: string,
    aggregateId: string,
    payload: unknown,
  ): Promise<void>;
}
