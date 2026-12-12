import { jest } from '@jest/globals';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';

describe('Tickets Service (e2e)', () => {
  let app: INestApplication<App>;
  let jwtService: JwtService;

  beforeEach(async () => {
    process.env.JWT_SECRET = 'e2e-tickets-secret-at-least-32-chars';

    const { AppModule } = await import('../src/app.module');
    const { DATABASE_CONNECTION, DATABASE_POOL } = await import(
      '../src/database/database.module'
    );
    const { KafkaService } = await import('../src/messaging/kafka.service');
    const { OutboxPublisher } = await import(
      '../src/messaging/outbox.publisher'
    );
    const { OUTBOX_WRITER } = await import(
      '../src/tickets/ports/outbox-writer.port'
    );
    const { TRANSACTION_MANAGER } = await import(
      '../src/tickets/ports/transaction-manager.port'
    );
    const { IDEMPOTENCY_STORE } = await import(
      '../src/tickets/ports/idempotency.port'
    );
    const { EVENT_STOCK_RESERVER } = await import(
      '../src/tickets/ports/event-inventory.port'
    );
    const { TICKET_REPOSITORY } = await import(
      '../src/tickets/ports/ticket-repository.port'
    );

    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(DATABASE_POOL)
      .useValue({ end: async () => {} })
      .overrideProvider(DATABASE_CONNECTION)
      .useValue({})
      .overrideProvider(KafkaService)
      .useValue({
        onModuleInit: async () => {},
        onModuleDestroy: async () => {},
        publish: jest.fn(),
      })
      .overrideProvider(OutboxPublisher)
      .useValue({ onApplicationBootstrap: async () => {} })
      .overrideProvider(TRANSACTION_MANAGER)
      .useValue({ runInTransaction: async (work: (tx: object) => Promise<unknown>) => work({}) })
      .overrideProvider(IDEMPOTENCY_STORE)
      .useValue({
        claim: async () => ({ status: 'claimed', payloadHash: 'h' }),
        attachTicket: jest.fn(),
      })
      .overrideProvider(EVENT_STOCK_RESERVER)
      .useValue({
        tryReserve: async () => ({
          id: '11111111-1111-4111-8111-111111111111',
          availableTickets: 98,
        }),
        findById: async () => null,
      })
      .overrideProvider(TICKET_REPOSITORY)
      .useValue({
        findByUserId: async () => [],
        findById: async () => null,
        countByEventId: async () => 0,
        create: async (_tx: object, data: Record<string, unknown>) => ({
          id: '33333333-3333-4333-8333-333333333333',
          ...data,
          createdAt: new Date(),
        }),
      })
      .overrideProvider(OUTBOX_WRITER)
      .useValue({ record: jest.fn() })
      .compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
    jwtService = moduleFixture.get(JwtService);
  });

  afterEach(async () => {
    await app.close();
  });

  it('POST /tickets/purchase rejects missing token with 401', async () => {
    await request(app.getHttpServer())
      .post('/tickets/purchase')
      .send({})
      .expect(401);
  });

  it('POST /tickets/purchase rejects missing Idempotency-Key with 400', async () => {
    const token = jwtService.sign({
      sub: 'cust-1',
      email: 'c@example.com',
      role: 'CUSTOMER',
    });

    await request(app.getHttpServer())
      .post('/tickets/purchase')
      .set('Authorization', `Bearer ${token}`)
      .send({
        eventId: '11111111-1111-4111-8111-111111111111',
        quantity: 2,
      })
      .expect(400);
  });

  it('POST /tickets/purchase rejects invalid UUID with 400', async () => {
    const token = jwtService.sign({
      sub: 'cust-1',
      email: 'c@example.com',
      role: 'CUSTOMER',
    });

    await request(app.getHttpServer())
      .post('/tickets/purchase')
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', 'key-1')
      .send({ eventId: 'not-a-uuid', quantity: 2 })
      .expect(400);
  });

  it('POST /tickets/purchase creates a ticket when valid', async () => {
    const token = jwtService.sign({
      sub: 'cust-1',
      email: 'c@example.com',
      role: 'CUSTOMER',
    });

    const res = await request(app.getHttpServer())
      .post('/tickets/purchase')
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', 'key-1')
      .send({
        eventId: '11111111-1111-4111-8111-111111111111',
        quantity: 2,
      })
      .expect(201);

    expect(res.body).toEqual(
      expect.objectContaining({
        id: '33333333-3333-4333-8333-333333333333',
        eventId: '11111111-1111-4111-8111-111111111111',
        userId: 'cust-1',
        quantity: 2,
      }),
    );
  });
});
