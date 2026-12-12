import { ConflictException, Injectable } from '@nestjs/common';
import { createHash } from 'crypto';
import { and, eq } from 'drizzle-orm';
import type { DbTransaction } from '../database/database.module';
import { idempotencyKeys } from '../database/schema';
import type {
  ClaimIdempotencyResult,
  IdempotencyPort,
} from './ports/idempotency.port';
import type { TransactionContext } from './ports/transaction-manager.port';

@Injectable()
export class IdempotencyService implements IdempotencyPort {
  hashPayload(payload: unknown): string {
    return createHash('sha256').update(JSON.stringify(payload)).digest('hex');
  }

  /**
   * Atomically claims an idempotency key for a user, or returns the completed
   * ticketId when the same payload was already processed.
   */
  async claim(
    txContext: TransactionContext,
    key: string,
    userId: string,
    payload: unknown,
  ): Promise<ClaimIdempotencyResult> {
    const tx = txContext as DbTransaction;
    const payloadHash = this.hashPayload(payload);

    const [claimedKey] = await tx
      .insert(idempotencyKeys)
      .values({ key, userId, payloadHash })
      .onConflictDoNothing({
        target: [idempotencyKeys.key, idempotencyKeys.userId],
      })
      .returning();

    if (claimedKey) {
      return { status: 'claimed', payloadHash };
    }

    const [existingRequest] = await tx
      .select()
      .from(idempotencyKeys)
      .where(
        and(
          eq(idempotencyKeys.key, key),
          eq(idempotencyKeys.userId, userId),
        ),
      )
      .limit(1);

    if (existingRequest?.ticketId) {
      if (existingRequest.payloadHash === payloadHash) {
        return { status: 'completed', ticketId: existingRequest.ticketId };
      }

      throw new ConflictException(
        'Idempotency key already used with different payload',
      );
    }

    throw new ConflictException(
      'A request with this idempotency key is already being processed. Please retry.',
    );
  }

  async attachTicket(
    txContext: TransactionContext,
    key: string,
    userId: string,
    ticketId: string,
  ): Promise<void> {
    const tx = txContext as DbTransaction;
    await tx
      .update(idempotencyKeys)
      .set({ ticketId })
      .where(
        and(
          eq(idempotencyKeys.key, key),
          eq(idempotencyKeys.userId, userId),
        ),
      );
  }
}
