import { Module } from '@nestjs/common';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { OUTBOX_WRITER } from '../events/ports/outbox-writer.port';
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
            groupId: 'events-service',
          },
        },
      },
    ]),
  ],
  providers: [
    KafkaService,
    OutboxPublisher,
    { provide: OUTBOX_WRITER, useClass: OutboxWriter },
  ],
  exports: [KafkaService, OUTBOX_WRITER],
})
export class KafkaModule {}
