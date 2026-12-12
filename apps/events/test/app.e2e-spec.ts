import { jest } from '@jest/globals';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';

describe('Events Service (e2e)', () => {
  let app: INestApplication<App>;
  let jwtService: JwtService;

  beforeEach(async () => {
    process.env.JWT_SECRET = 'e2e-events-secret-at-least-32-chars';

    const { AppModule } = await import('../src/app.module');
    const { DATABASE_CONNECTION, DATABASE_POOL } = await import(
      '../src/database/database.module'
    );
    const { KafkaService } = await import('../src/messaging/kafka.service');
    const { OutboxPublisher } = await import(
      '../src/messaging/outbox.publisher'
    );
    const { OUTBOX_WRITER } = await import(
      '../src/events/ports/outbox-writer.port'
    );
    const { TRANSACTION_MANAGER } = await import(
      '../src/events/ports/transaction-manager.port'
    );
    const { EVENT_READ_REPOSITORY, EVENT_WRITE_REPOSITORY } = await import(
      '../src/events/ports/event-repository.port'
    );

    const storedEvents: Array<Record<string, unknown>> = [];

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
      .overrideProvider(OUTBOX_WRITER)
      .useValue({ record: jest.fn() })
      .overrideProvider(EVENT_READ_REPOSITORY)
      .useValue({
        findAll: async () => storedEvents,
        findById: async (id: string) =>
          storedEvents.find((e) => e.id === id) ?? null,
      })
      .overrideProvider(EVENT_WRITE_REPOSITORY)
      .useValue({
        findByIdForUpdate: async () => null,
        create: async (_tx: object, data: Record<string, unknown>) => {
          const created = {
            id: '22222222-2222-2222-2222-222222222222',
            ...data,
            description: data.description ?? null,
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          storedEvents.push(created);
          return created;
        },
        update: async () => null,
        delete: async () => {},
      })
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

  it('POST /events rejects unauthenticated requests with 401', async () => {
    await request(app.getHttpServer()).post('/events').send({}).expect(401);
  });

  it('POST /events rejects CUSTOMER role with 403', async () => {
    const token = jwtService.sign({
      sub: 'user-1',
      email: 'c@example.com',
      role: 'CUSTOMER',
    });

    await request(app.getHttpServer())
      .post('/events')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Concert',
        location: 'NYC',
        startsAt: '2026-12-01T00:00:00Z',
        capacity: 100,
      })
      .expect(403);
  });

  it('POST /events rejects invalid DTO payload with 400', async () => {
    const token = jwtService.sign({
      sub: 'org-1',
      email: 'o@example.com',
      role: 'ORGANIZER',
    });

    await request(app.getHttpServer())
      .post('/events')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: '', capacity: -5 })
      .expect(400);
  });

  it('POST /events creates an event and GET /events returns it', async () => {
    const token = jwtService.sign({
      sub: 'org-1',
      email: 'o@example.com',
      role: 'ORGANIZER',
    });

    const createRes = await request(app.getHttpServer())
      .post('/events')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Concert',
        location: 'NYC',
        startsAt: '2026-12-01T00:00:00Z',
        capacity: 100,
      })
      .expect(201);

    expect(createRes.body.id).toBe('22222222-2222-2222-2222-222222222222');

    const listRes = await request(app.getHttpServer()).get('/events').expect(200);
    expect(listRes.body).toHaveLength(1);
    expect(listRes.body[0].name).toBe('Concert');
  });
});
