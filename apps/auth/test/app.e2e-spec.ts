import { jest } from '@jest/globals';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';

describe('Auth Service (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    process.env.JWT_SECRET = 'e2e-auth-secret-at-least-32-characters';

    const { AppModule } = await import('../src/app.module');
    const { DATABASE_CONNECTION, DATABASE_POOL } = await import(
      '../src/database/database.module'
    );
    const { KafkaService } = await import('../src/messaging/kafka.service');
    const { OutboxPublisher } = await import(
      '../src/messaging/outbox.publisher'
    );
    const { OUTBOX_WRITER } = await import(
      '../src/auth/ports/outbox-writer.port'
    );
    const { TRANSACTION_MANAGER } = await import(
      '../src/auth/ports/transaction-manager.port'
    );
    const { USER_REPOSITORY } = await import(
      '../src/auth/ports/user-repository.port'
    );

    const usersByEmail = new Map<
      string,
      { id: string; email: string; role: string; passwordHash: string; createdAt: Date }
    >();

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
      .overrideProvider(USER_REPOSITORY)
      .useValue({
        createIfEmailAvailable: async (
          _tx: object,
          data: { email: string; passwordHash: string; role: string },
        ) => {
          if (usersByEmail.has(data.email)) return null;
          const user = {
            id: '11111111-1111-1111-1111-111111111111',
            email: data.email,
            role: data.role,
            passwordHash: data.passwordHash,
            createdAt: new Date(),
          };
          usersByEmail.set(data.email, user);
          return {
            id: user.id,
            email: user.email,
            role: user.role,
            createdAt: user.createdAt,
          };
        },
        findByEmail: async (email: string) => usersByEmail.get(email) ?? null,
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
  });

  afterEach(async () => {
    await app.close();
  });

  it('POST /auth/register rejects invalid email with 400', async () => {
    await request(app.getHttpServer())
      .post('/auth/register')
      .send({ email: 'not-an-email', password: 'password123' })
      .expect(400);
  });

  it('POST /auth/register and POST /auth/login work end-to-end with real JWT & Argon2', async () => {
    await request(app.getHttpServer())
      .post('/auth/register')
      .send({ email: 'alice@example.com', password: 'password123' })
      .expect(201);

    const loginRes = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'alice@example.com', password: 'password123' })
      .expect(201);

    expect(loginRes.body.accessToken).toEqual(expect.any(String));
    expect(loginRes.body.user).toEqual({
      id: '11111111-1111-1111-1111-111111111111',
      email: 'alice@example.com',
      role: 'CUSTOMER',
    });
  });
});
