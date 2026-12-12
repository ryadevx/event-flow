import { Injectable } from '@nestjs/common';
import type { DbTransaction } from '../database/database.module';
import { outboxEvents } from '../database/schema';
import type { OutboxWriterPort } from '../tickets/ports/outbox-writer.port';
import type { TransactionContext } from '../tickets/ports/transaction-manager.port';

@Injectable()
export class OutboxWriter implements OutboxWriterPort {
  async record(
    txContext: TransactionContext,
    type: string,
    aggregateId: string,
    payload: unknown,
  ): Promise<void> {
    const tx = txContext as DbTransaction;
    await tx.insert(outboxEvents).values({
      type,
      aggregateId,
      payload: JSON.stringify(payload),
    });
  }
}
