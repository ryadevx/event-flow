import { Module } from '@nestjs/common';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { OUTBOX_WRITER } from '../tickets/ports/outbox-writer.port';
import { InboxService } from './inbox.service';
import { KafkaService } from './kafka.service';
import { OutboxPublisher } from './outbox.publisher';
import { OutboxWriter } from './outbox.writer';

@Module({
  imports: [
    ClientsModule.register([
      {
        name: 'KAFKA_SERVICE',
        transport: Transport.KAFKA,
        options: {
          client: {
            clientId: process.env.KAFKA_CLIENT_ID,
            brokers: [process.env.KAFKA_BROKER!],
            sasl: process.env.KAFKA_SASL_USERNAME
              ? {
                  mechanism:
                    (process.env.KAFKA_SASL_MECHANISM as any) ||
                    'scram-sha-256',
                  username: process.env.KAFKA_SASL_USERNAME,
                  password: process.env.KAFKA_SASL_PASSWORD!,
                }
              : undefined,
          },
          consumer: {
            groupId: 'tickets-service-client',
          },
        },
      },
    ]),
  ],
  providers: [
    KafkaService,
    OutboxPublisher,
    InboxService,
    { provide: OUTBOX_WRITER, useClass: OutboxWriter },
  ],
  exports: [KafkaService, InboxService, OUTBOX_WRITER],
})
export class KafkaModule {}
