import {
  Inject,
  Injectable,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import {
  DATABASE_CONNECTION,
  type DbTransaction,
  type DrizzleDb,
} from '../database/database.module';
import { outboxEvents } from '../database/schema';
import { KafkaService } from './kafka.service';

@Injectable()
export class OutboxPublisher
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private isPublishing = false;
  private isStopped = false;
  private pollTimer?: NodeJS.Timeout;

  constructor(
    private readonly kafkaService: KafkaService,
    @Inject(DATABASE_CONNECTION)
    private readonly db: DrizzleDb,
  ) {}

  async onApplicationBootstrap() {
    await this.publishPendingEvents();
    this.scheduleNextPoll();
  }

  onModuleDestroy() {
    this.isStopped = true;
    if (this.pollTimer) {
      clearTimeout(this.pollTimer);
    }
  }

  private scheduleNextPoll() {
    if (this.isStopped) {
      return;
    }

    this.pollTimer = setTimeout(async () => {
      await this.publishPendingEvents();
      this.scheduleNextPoll();
    }, 2000);
  }

  private async publishPendingEvents() {
    if (this.isPublishing || this.isStopped) {
      return;
    }

    this.isPublishing = true;

    try {
      await this.db.transaction(async (tx: DbTransaction) => {
        const pendingEvents = await tx.execute(sql`
          SELECT *
          FROM outbox_events
          WHERE published_at IS NULL
          ORDER BY created_at
          LIMIT 10
          FOR UPDATE SKIP LOCKED
        `);

        const rows =
          pendingEvents.rows as (typeof outboxEvents.$inferSelect)[];

        for (const event of rows) {
          const aggregateId = (event as any).aggregate_id ?? event.aggregateId;
          try {
            await this.kafkaService.publish(
              event.type,
              {
                id: event.id,
                aggregateId,
                payload: JSON.parse(event.payload),
              },
              aggregateId,
            );

            await tx
              .update(outboxEvents)
              .set({ publishedAt: new Date() })
              .where(eq(outboxEvents.id, event.id));

            console.log(`Published outbox event: ${event.type} (${event.id})`);
          } catch (error) {
            console.error(
              `Failed to publish outbox event ${event.id}:`,
              error,
            );
          }
        }
      });
    } finally {
      this.isPublishing = false;
    }
  }
}
