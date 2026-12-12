import { jest } from '@jest/globals';
import { HttpService } from '@nestjs/axios';
import { type INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { of } from 'rxjs';
import request from 'supertest';
import { App } from 'supertest/types';

describe('API Gateway (e2e)', () => {
  let app: INestApplication<App>;
  let jwtService: JwtService;
  let httpService: { request: jest.Mock };

  beforeEach(async () => {
    process.env.JWT_SECRET = 'e2e-gateway-secret-at-least-32-chars';
    process.env.AUTH_SERVICE_URL = 'http://auth:3001';
    process.env.EVENTS_SERVICE_URL = 'http://events:3002';
    process.env.TICKETS_SERVICE_URL = 'http://tickets:3003';

    const { AppModule } = await import('../src/app.module');

    httpService = {
      request: jest
        .fn()
        .mockReturnValue(of({ status: 200, data: { proxied: true } })),
    };

    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(HttpService)
      .useValue(httpService)
      .compile();

    app = moduleFixture.createNestApplication();
    await app.init();
    jwtService = moduleFixture.get(JwtService);
  });

  afterEach(async () => {
    await app.close();
  });

  it('GET /events forwards publicly without a token', async () => {
    await request(app.getHttpServer())
      .get('/events')
      .expect(200)
      .expect({ proxied: true });

    expect(httpService.request).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'GET',
        url: 'http://events:3002/events',
      }),
    );
  });

  it('POST /events returns 401 without a token', async () => {
    await request(app.getHttpServer()).post('/events').send({}).expect(401);
  });

  it('POST /events returns 403 for CUSTOMER token', async () => {
    const customerToken = jwtService.sign({
      sub: 'u1',
      email: 'c@example.com',
      role: 'CUSTOMER',
    });

    await request(app.getHttpServer())
      .post('/events')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ name: 'Show' })
      .expect(403);
  });

  it('POST /events preserves upstream 201 status for ORGANIZER token', async () => {
    httpService.request.mockReturnValue(
      of({ status: 201, data: { proxied: true } }),
    );
    const organizerToken = jwtService.sign({
      sub: 'u2',
      email: 'org@example.com',
      role: 'ORGANIZER',
    });

    await request(app.getHttpServer())
      .post('/events')
      .set('Authorization', `Bearer ${organizerToken}`)
      .send({ name: 'Show' })
      .expect(201)
      .expect({ proxied: true });
  });

  it('GET /unknown returns 404', async () => {
    await request(app.getHttpServer()).get('/unknown').expect(404);
  });
});
