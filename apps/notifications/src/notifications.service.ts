import { Inject, Injectable } from '@nestjs/common';
import {
  NOTIFICATION_CHANNELS,
  type NotificationChannel,
  type NotificationPayload,
} from './channels/notification-channel.interface';

@Injectable()
export class NotificationsService {
  constructor(
    @Inject(NOTIFICATION_CHANNELS)
    private readonly channels: NotificationChannel[],
  ) {}

  async sendTicketPurchasedNotification(data: {
    ticketId: string;
    eventId: string;
    userId: string;
    quantity: number;
  }) {
    const message = `Ticket purchased successfully. Ticket ID: ${data.ticketId}, Event ID: ${data.eventId}, Quantity: ${data.quantity}`;

    const payload: NotificationPayload = {
      ...data,
      message,
    };

    await Promise.all(this.channels.map((channel) => channel.send(payload)));

    return {
      success: true,
      message,
    };
  }
}
