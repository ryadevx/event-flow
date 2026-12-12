import { jest } from '@jest/globals';
import { ConflictException } from '@nestjs/common';
import { IdempotencyService } from './idempotency.service';
import type { TransactionContext } from './ports/transaction-manager.port';

describe('IdempotencyService', () => {
  let service: IdempotencyService;

  beforeEach(() => {
    service = new IdempotencyService();
  });

  function createFakeTx(options: {
    inserted?: unknown[];
    existing?: unknown[];
  }): TransactionContext {
    return {
      insert: jest.fn().mockReturnValue({
        values: jest.fn().mockReturnValue({
          onConflictDoNothing: jest.fn().mockReturnValue({
            returning: jest
              .fn<() => Promise<unknown[]>>()
              .mockResolvedValue(options.inserted ?? []),
          }),
        }),
      }),
      select: jest.fn().mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            limit: jest
              .fn<() => Promise<unknown[]>>()
              .mockResolvedValue(options.existing ?? []),
          }),
        }),
      }),
    } as unknown as TransactionContext;
  }

  it('should produce consistent SHA-256 hashes for the same payload', () => {
    const hashA = service.hashPayload({ eventId: 'e1', quantity: 2 });
    const hashB = service.hashPayload({ eventId: 'e1', quantity: 2 });
    const hashC = service.hashPayload({ eventId: 'e1', quantity: 3 });

    expect(hashA).toBe(hashB);
    expect(hashA).not.toBe(hashC);
  });

  it('should claim a brand-new idempotency key', async () => {
    const tx = createFakeTx({ inserted: [{ key: 'k1', userId: 'u1' }] });

    const result = await service.claim(tx, 'k1', 'u1', {
      eventId: 'e1',
      quantity: 2,
    });

    expect(result.status).toBe('claimed');
  });

  it('should return completed ticketId when key and payload match', async () => {
    const payload = { eventId: 'e1', quantity: 2 };
    const payloadHash = service.hashPayload(payload);
    const tx = createFakeTx({
      inserted: [],
      existing: [{ key: 'k1', userId: 'u1', ticketId: 'ticket-99', payloadHash }],
    });

    const result = await service.claim(tx, 'k1', 'u1', payload);

    expect(result).toEqual({ status: 'completed', ticketId: 'ticket-99' });
  });

  it('should throw ConflictException when key is reused with different payload', async () => {
    const tx = createFakeTx({
      inserted: [],
      existing: [
        {
          key: 'k1',
          userId: 'u1',
          ticketId: 'ticket-99',
          payloadHash: 'different-hash',
        },
      ],
    });

    await expect(
      service.claim(tx, 'k1', 'u1', { eventId: 'e1', quantity: 5 }),
    ).rejects.toThrow(ConflictException);
  });

  it('should throw ConflictException when key is still being processed', async () => {
    const tx = createFakeTx({
      inserted: [],
      existing: [{ key: 'k1', userId: 'u1', ticketId: null, payloadHash: 'h' }],
    });

    await expect(
      service.claim(tx, 'k1', 'u1', { eventId: 'e1', quantity: 2 }),
    ).rejects.toThrow('already being processed');
  });
});
