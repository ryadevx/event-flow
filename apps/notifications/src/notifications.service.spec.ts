import { jest } from '@jest/globals';
import { Test, TestingModule } from '@nestjs/testing';
import {
  NOTIFICATION_CHANNELS,
  type NotificationChannel,
} from './channels/notification-channel.interface';
import { NotificationsService } from './notifications.service';

describe('NotificationsService', () => {
  let service: NotificationsService;
  let channelOne: jest.Mocked<NotificationChannel>;
  let channelTwo: jest.Mocked<NotificationChannel>;

  beforeEach(async () => {
    channelOne = { send: jest.fn<NotificationChannel['send']>().mockResolvedValue(undefined) };
    channelTwo = { send: jest.fn<NotificationChannel['send']>().mockResolvedValue(undefined) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NotificationsService,
        {
          provide: NOTIFICATION_CHANNELS,
          useValue: [channelOne, channelTwo],
        },
      ],
    }).compile();

    service = module.get(NotificationsService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should send the formatted message to every registered channel', async () => {
    const input = {
      ticketId: 'ticket-1',
      eventId: 'event-1',
      userId: 'user-1',
      quantity: 2,
    };

    const result = await service.sendTicketPurchasedNotification(input);

    const expectedMessage =
      'Ticket purchased successfully. Ticket ID: ticket-1, Event ID: event-1, Quantity: 2';

    expect(result).toEqual({
      success: true,
      message: expectedMessage,
    });
    expect(channelOne.send).toHaveBeenCalledWith({
      ...input,
      message: expectedMessage,
    });
    expect(channelTwo.send).toHaveBeenCalledWith({
      ...input,
      message: expectedMessage,
    });
  });
});
