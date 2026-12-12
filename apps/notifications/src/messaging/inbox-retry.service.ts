import { Inject, Injectable } from '@nestjs/common';
import {
  INBOX_REPOSITORY,
  type InboxRepositoryPort,
} from './ports/inbox-repository.port';
import {
  MESSAGE_PUBLISHER,
  type MessagePublisherPort,
} from './ports/message-publisher.port';

const MAX_RETRIES = 3;

@Injectable()
export class InboxRetryService {
  constructor(
    @Inject(INBOX_REPOSITORY)
    private readonly inboxRepository: InboxRepositoryPort,
    @Inject(MESSAGE_PUBLISHER)
    private readonly messagePublisher: MessagePublisherPort,
  ) {}

  async process(
    eventId: string,
    topic: string,
    rawMessage: unknown,
    handler: () => Promise<void>,
  ): Promise<void> {
    const existingRecord = await this.inboxRepository.findById(eventId);

    if (
      existingRecord &&
      (!existingRecord.lastError || existingRecord.retryCount >= MAX_RETRIES)
    ) {
      console.log(`Duplicate event ignored: ${eventId}`);
      return;
    }

    try {
      await handler();
      await this.inboxRepository.markProcessed(
        eventId,
        topic,
        Boolean(existingRecord),
      );
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);

      const retryCount = await this.inboxRepository.recordFailure(
        eventId,
        topic,
        errorMessage,
        Boolean(existingRecord),
      );

      if (retryCount >= MAX_RETRIES) {
        await this.messagePublisher.publish(`${topic}.dlq`, rawMessage, eventId);
        console.error(
          `Message ${eventId} sent to DLQ after ${MAX_RETRIES} retries`,
        );
        return;
      }

      throw error;
    }
  }
}
