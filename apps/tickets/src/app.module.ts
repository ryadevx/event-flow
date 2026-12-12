import 'dotenv/config';

import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { JwtAuthGuard } from '@event-ticketing/shared';

import { DatabaseModule } from './database/database.module';
import { DrizzleTransactionManager } from './database/drizzle-transaction-manager';
import { KafkaConsumerController } from './messaging/kafka.consumer';
import { KafkaModule } from './messaging/kafka.module';
import { EventInventoryRepository } from './tickets/event-inventory.repository';
import { EventProjectionService } from './tickets/event-projection.service';
import { IdempotencyService } from './tickets/idempotency.service';
import {
  EVENT_PROJECTION_STORE,
  EVENT_STOCK_RESERVER,
} from './tickets/ports/event-inventory.port';
import { IDEMPOTENCY_STORE } from './tickets/ports/idempotency.port';
import { TICKET_REPOSITORY } from './tickets/ports/ticket-repository.port';
import { TRANSACTION_MANAGER } from './tickets/ports/transaction-manager.port';
import { TicketRepository } from './tickets/ticket.repository';
import { TicketsController } from './tickets/tickets.controller';
import { TicketsService } from './tickets/tickets.service';

@Module({
  imports: [
    DatabaseModule,
    JwtModule.register({
      secret: process.env.JWT_SECRET,
    }),
    KafkaModule,
  ],
  controllers: [KafkaConsumerController, TicketsController],
  providers: [
    TicketsService,
    EventProjectionService,
    EventInventoryRepository,
    { provide: TRANSACTION_MANAGER, useClass: DrizzleTransactionManager },
    { provide: IDEMPOTENCY_STORE, useClass: IdempotencyService },
    { provide: EVENT_STOCK_RESERVER, useExisting: EventInventoryRepository },
    { provide: EVENT_PROJECTION_STORE, useExisting: EventInventoryRepository },
    { provide: TICKET_REPOSITORY, useClass: TicketRepository },
    JwtAuthGuard,
  ],
})
export class AppModule {}
