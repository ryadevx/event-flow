import 'dotenv/config';

import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { JwtAuthGuard } from '@event-ticketing/shared';

import { DatabaseModule } from './database/database.module';
import { DrizzleTransactionManager } from './database/drizzle-transaction-manager';
import { EventRepository } from './events/event.repository';
import { EventsController } from './events/events.controller';
import { EventsService } from './events/events.service';
import {
  EVENT_READ_REPOSITORY,
  EVENT_WRITE_REPOSITORY,
} from './events/ports/event-repository.port';
import { TRANSACTION_MANAGER } from './events/ports/transaction-manager.port';
import { KafkaModule } from './messaging/kafka.module';

@Module({
  imports: [
    DatabaseModule,
    JwtModule.register({
      secret: process.env.JWT_SECRET,
    }),

    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 20,
      },
    ]),

    KafkaModule,
  ],
  controllers: [EventsController],
  providers: [
    EventsService,
    EventRepository,
    { provide: TRANSACTION_MANAGER, useClass: DrizzleTransactionManager },
    { provide: EVENT_READ_REPOSITORY, useExisting: EventRepository },
    { provide: EVENT_WRITE_REPOSITORY, useExisting: EventRepository },
    JwtAuthGuard,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule {}
