import { Controller } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import {
  EventCreatedSchema,
  EventDeletedSchema,
  EventUpdatedSchema,
  KafkaTopics,
} from '@event-ticketing/shared';
import { EventProjectionService } from '../tickets/event-projection.service';
import { InboxService } from './inbox.service';

@Controller()
export class KafkaConsumerController {
  constructor(
    private readonly inboxService: InboxService,
    private readonly eventProjectionService: EventProjectionService,
  ) {}

  @MessagePattern(KafkaTopics.EVENT_CREATED)
  async handleEventCreated(@Payload() message: any) {
    const parsed = EventCreatedSchema.safeParse(message?.payload ?? message);
    if (!parsed.success) {
      console.error('Invalid event.created payload:', parsed.error);
      return;
    }

    const messageId = message.id;
    const processed = await this.inboxService.runOnce(
      messageId,
      KafkaTopics.EVENT_CREATED,
      (tx) => this.eventProjectionService.syncCreated(tx, parsed.data),
    );

    if (!processed) {
      console.log(`Duplicate event ignored: ${messageId}`);
      return;
    }

    console.log(`Event synchronized: ${parsed.data.eventId}`);
  }

  @MessagePattern(KafkaTopics.EVENT_UPDATED)
  async handleEventUpdated(@Payload() message: any) {
    const parsed = EventUpdatedSchema.safeParse(message?.payload ?? message);
    if (!parsed.success) {
      console.error('Invalid event.updated payload:', parsed.error);
      return;
    }

    const messageId = message.id;
    const processed = await this.inboxService.runOnce(
      messageId,
      KafkaTopics.EVENT_UPDATED,
      (tx) => this.eventProjectionService.syncUpdated(tx, parsed.data),
    );

    if (!processed) {
      console.log(`Duplicate event.updated ignored: ${messageId}`);
      return;
    }

    console.log(`Event updated locally: ${parsed.data.eventId}`);
  }

  @MessagePattern(KafkaTopics.EVENT_DELETED)
  async handleEventDeleted(@Payload() message: any) {
    const parsed = EventDeletedSchema.safeParse(message?.payload ?? message);
    if (!parsed.success) {
      console.error('Invalid event.deleted payload:', parsed.error);
      return;
    }

    const messageId = message.id;
    const processed = await this.inboxService.runOnce(
      messageId,
      KafkaTopics.EVENT_DELETED,
      (tx) =>
        this.eventProjectionService.syncDeleted(tx, parsed.data.eventId),
    );

    if (!processed) {
      console.log(`Duplicate event.deleted ignored: ${messageId}`);
      return;
    }

    console.log(`Event deleted locally: ${parsed.data.eventId}`);
  }
}
