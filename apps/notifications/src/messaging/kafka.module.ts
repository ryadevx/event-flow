import { Module } from '@nestjs/common';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { InboxRetryService } from './inbox-retry.service';
import { InboxRepository } from './inbox.repository';
import { KafkaService } from './kafka.service';
import { INBOX_REPOSITORY } from './ports/inbox-repository.port';
import { MESSAGE_PUBLISHER } from './ports/message-publisher.port';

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
            groupId: 'notifications-service-client',
          },
        },
      },
    ]),
  ],
  providers: [
    KafkaService,
    InboxRetryService,
    { provide: INBOX_REPOSITORY, useClass: InboxRepository },
    { provide: MESSAGE_PUBLISHER, useExisting: KafkaService },
  ],
  exports: [KafkaService, MESSAGE_PUBLISHER, InboxRetryService],
})
export class KafkaModule {}
