export const INBOX_REPOSITORY = Symbol('INBOX_REPOSITORY');

export interface InboxRecord {
  id: string;
  type: string;
  processedAt: Date;
  retryCount: number;
  lastError: string | null;
}

export interface InboxRepositoryPort {
  findById(eventId: string): Promise<InboxRecord | null>;

  markProcessed(
    eventId: string,
    type: string,
    hasExistingRecord: boolean,
  ): Promise<void>;

  recordFailure(
    eventId: string,
    type: string,
    errorMessage: string,
    hasExistingRecord: boolean,
  ): Promise<number>;
}
