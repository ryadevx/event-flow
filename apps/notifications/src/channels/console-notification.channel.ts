import { Injectable } from '@nestjs/common';
import type {
  NotificationChannel,
  NotificationPayload,
} from './notification-channel.interface';

@Injectable()
export class ConsoleNotificationChannel implements NotificationChannel {
  async send(payload: NotificationPayload): Promise<void> {
    console.log('NOTIFICATION:', payload.message);
  }
}
