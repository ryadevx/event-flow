import type { TransactionContext } from './transaction-manager.port';

export const IDEMPOTENCY_STORE = Symbol('IDEMPOTENCY_STORE');

export type ClaimIdempotencyResult =
  | { status: 'claimed'; payloadHash: string }
  | { status: 'completed'; ticketId: string };

export interface IdempotencyPort {
  claim(
    tx: TransactionContext,
    key: string,
    userId: string,
    payload: unknown,
  ): Promise<ClaimIdempotencyResult>;

  attachTicket(
    tx: TransactionContext,
    key: string,
    userId: string,
    ticketId: string,
  ): Promise<void>;
}
