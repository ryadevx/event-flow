import { Inject, Injectable } from '@nestjs/common';
import {
  DATABASE_CONNECTION,
  type DbTransaction,
  type DrizzleDb,
} from '../database/database.module';
import { inboxEvents } from '../database/schema';
import type { TransactionContext } from '../tickets/ports/transaction-manager.port';

@Injectable()
export class InboxService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: DrizzleDb,
  ) {}

  /**
   * Executes handler inside a transaction only if messageId has not been
   * recorded in inbox_events yet. Returns true when executed, false if duplicate.
   */
  async runOnce(
    messageId: string,
    type: string,
    handler: (tx: TransactionContext) => Promise<void>,
  ): Promise<boolean> {
    return this.db.transaction(async (tx: DbTransaction) => {
      const [claimedEvent] = await tx
        .insert(inboxEvents)
        .values({ id: messageId, type })
        .onConflictDoNothing({ target: inboxEvents.id })
        .returning();

      if (!claimedEvent) {
        return false;
      }

      await handler(tx);
      return true;
    });
  }
}
