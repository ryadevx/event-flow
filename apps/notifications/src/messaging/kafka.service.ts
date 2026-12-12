import {
  Inject,
  Injectable,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ClientKafka } from '@nestjs/microservices';
import { firstValueFrom } from 'rxjs';
import type { MessagePublisherPort } from './ports/message-publisher.port';

@Injectable()
export class KafkaService
  implements OnModuleInit, OnModuleDestroy, MessagePublisherPort
{
  constructor(
    @Inject('KAFKA_SERVICE')
    private readonly kafkaClient: ClientKafka,
  ) {}

  async onModuleInit() {
    await this.kafkaClient.connect();
  }

  async onModuleDestroy() {
    await this.kafkaClient.close();
  }

  async publish(topic: string, message: unknown, key?: string) {
    await firstValueFrom(
      this.kafkaClient.emit(topic, {
        key: key || (message as any)?.aggregateId || (message as any)?.id,
        value: message,
      }),
    );
  }
}
