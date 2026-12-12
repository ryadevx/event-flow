import { Module } from '@nestjs/common';
import { ConsoleNotificationChannel } from './channels/console-notification.channel';
import { NOTIFICATION_CHANNELS } from './channels/notification-channel.interface';
import { DatabaseModule } from './database/database.module';
import { KafkaConsumerController } from './messaging/kafka.consumer';
import { KafkaModule } from './messaging/kafka.module';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';

@Module({
  imports: [DatabaseModule, KafkaModule],
  controllers: [NotificationsController, KafkaConsumerController],
  providers: [
    ConsoleNotificationChannel,
    {
      provide: NOTIFICATION_CHANNELS,
      useFactory: (consoleChannel: ConsoleNotificationChannel) => [
        consoleChannel,
      ],
      inject: [ConsoleNotificationChannel],
    },
    NotificationsService,
  ],
})
export class NotificationsModule {}
