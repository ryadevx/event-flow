import { Controller } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import { KafkaTopics, TicketPurchasedSchema } from '@event-ticketing/shared';
import { NotificationsService } from '../notifications.service';
import { InboxRetryService } from './inbox-retry.service';

@Controller()
export class KafkaConsumerController {
  constructor(
    private readonly inboxRetryService: InboxRetryService,
    private readonly notificationsService: NotificationsService,
  ) {}

  @MessagePattern(KafkaTopics.TICKET_PURCHASED)
  async handleTicketPurchased(@Payload() message: any) {
    const parsed = TicketPurchasedSchema.safeParse(message?.payload ?? message);

    if (!parsed.success) {
      console.error('Invalid ticket.purchased payload:', parsed.error);
      return;
    }

    const eventId = message?.id;
    if (!eventId) {
      console.error('Missing message id for ticket.purchased event');
      return;
    }

    await this.inboxRetryService.process(
      eventId,
      KafkaTopics.TICKET_PURCHASED,
      message,
      async () => {
        await this.notificationsService.sendTicketPurchasedNotification(
          parsed.data,
        );
      },
    );
  }
}
