import { Inject, Injectable } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import {
  DATABASE_CONNECTION,
  type DrizzleDb,
} from '../database/database.module';
import { inboxEvents } from '../database/schema';
import type {
  InboxRecord,
  InboxRepositoryPort,
} from './ports/inbox-repository.port';

@Injectable()
export class InboxRepository implements InboxRepositoryPort {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: DrizzleDb,
  ) {}

  async findById(eventId: string): Promise<InboxRecord | null> {
    const [record] = await this.db
      .select()
      .from(inboxEvents)
      .where(eq(inboxEvents.id, eventId))
      .limit(1);

    return record ?? null;
  }

  async markProcessed(
    eventId: string,
    type: string,
    hasExistingRecord: boolean,
  ): Promise<void> {
    if (hasExistingRecord) {
      await this.db
        .update(inboxEvents)
        .set({
          lastError: null,
          processedAt: new Date(),
        })
        .where(eq(inboxEvents.id, eventId));
      return;
    }

    await this.db
      .insert(inboxEvents)
      .values({
        id: eventId,
        type,
        retryCount: 0,
        lastError: null,
      })
      .onConflictDoNothing();
  }

  async recordFailure(
    eventId: string,
    type: string,
    errorMessage: string,
    hasExistingRecord: boolean,
  ): Promise<number> {
    if (hasExistingRecord) {
      await this.db
        .update(inboxEvents)
        .set({
          retryCount: sql`${inboxEvents.retryCount} + 1`,
          lastError: errorMessage,
        })
        .where(eq(inboxEvents.id, eventId));
    } else {
      await this.db
        .insert(inboxEvents)
        .values({
          id: eventId,
          type,
          retryCount: 1,
          lastError: errorMessage,
        })
        .onConflictDoNothing();
    }

    const updated = await this.findById(eventId);
    return updated?.retryCount ?? 0;
  }
}
