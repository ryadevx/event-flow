import { jest } from '@jest/globals';
import { Test, TestingModule } from '@nestjs/testing';
import { InboxRetryService } from './inbox-retry.service';
import {
  INBOX_REPOSITORY,
  type InboxRepositoryPort,
} from './ports/inbox-repository.port';
import {
  MESSAGE_PUBLISHER,
  type MessagePublisherPort,
} from './ports/message-publisher.port';

describe('InboxRetryService', () => {
  let service: InboxRetryService;
  let inboxRepository: jest.Mocked<InboxRepositoryPort>;
  let messagePublisher: jest.Mocked<MessagePublisherPort>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        InboxRetryService,
        {
          provide: INBOX_REPOSITORY,
          useValue: {
            findById: jest.fn(),
            markProcessed: jest.fn(),
            recordFailure: jest.fn(),
          },
        },
        {
          provide: MESSAGE_PUBLISHER,
          useValue: {
            publish: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get(InboxRetryService);
    inboxRepository = module.get(INBOX_REPOSITORY);
    messagePublisher = module.get(MESSAGE_PUBLISHER);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should process a new message and mark it as processed', async () => {
    inboxRepository.findById.mockResolvedValue(null);
    const handler = jest.fn<() => Promise<void>>().mockResolvedValue(undefined);

    await service.process('msg-1', 'ticket.purchased', { id: 'msg-1' }, handler);

    expect(handler).toHaveBeenCalledTimes(1);
    expect(inboxRepository.markProcessed).toHaveBeenCalledWith(
      'msg-1',
      'ticket.purchased',
      false,
    );
    expect(messagePublisher.publish).not.toHaveBeenCalled();
  });

  it('should ignore a message that was already processed', async () => {
    inboxRepository.findById.mockResolvedValue({
      id: 'msg-1',
      type: 'ticket.purchased',
      processedAt: new Date(),
      retryCount: 0,
      lastError: null,
    });
    const handler = jest.fn<() => Promise<void>>();

    await service.process('msg-1', 'ticket.purchased', { id: 'msg-1' }, handler);

    expect(handler).not.toHaveBeenCalled();
    expect(inboxRepository.markProcessed).not.toHaveBeenCalled();
  });

  it('should record failure and rethrow when retries are below max', async () => {
    inboxRepository.findById.mockResolvedValue(null);
    inboxRepository.recordFailure.mockResolvedValue(1);
    const handler = jest
      .fn<() => Promise<void>>()
      .mockRejectedValue(new Error('SMTP down'));

    await expect(
      service.process('msg-1', 'ticket.purchased', { id: 'msg-1' }, handler),
    ).rejects.toThrow('SMTP down');

    expect(inboxRepository.recordFailure).toHaveBeenCalledWith(
      'msg-1',
      'ticket.purchased',
      'SMTP down',
      false,
    );
    expect(messagePublisher.publish).not.toHaveBeenCalled();
  });

  it('should send message to DLQ when retries reach 3', async () => {
    inboxRepository.findById.mockResolvedValue({
      id: 'msg-1',
      type: 'ticket.purchased',
      processedAt: new Date(),
      retryCount: 2,
      lastError: 'Previous error',
    });
    inboxRepository.recordFailure.mockResolvedValue(3);
    const rawMessage = { id: 'msg-1', payload: {} };
    const handler = jest
      .fn<() => Promise<void>>()
      .mockRejectedValue(new Error('Still failing'));

    await service.process('msg-1', 'ticket.purchased', rawMessage, handler);

    expect(messagePublisher.publish).toHaveBeenCalledWith(
      'ticket.purchased.dlq',
      rawMessage,
      'msg-1',
    );
  });
});
