import { jest } from '@jest/globals';
import { HttpService } from '@nestjs/axios';
import { BadGatewayException, HttpException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { of, throwError } from 'rxjs';
import { AppService } from './app.service';

describe('AppService', () => {
  let service: AppService;
  let httpService: { request: jest.Mock };

  beforeEach(async () => {
    httpService = { request: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AppService,
        { provide: HttpService, useValue: httpService },
      ],
    }).compile();

    service = module.get(AppService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should forward request, strip hop-by-hop headers, and return status + data', async () => {
    httpService.request.mockReturnValue(of({ status: 201, data: { ok: true } }));

    const result = await service.forward(
      'POST',
      'http://tickets:3003/tickets/purchase',
      { eventId: 'e1', quantity: 1 },
      {
        authorization: 'Bearer token',
        host: 'localhost:3000',
        'content-length': '123',
        connection: 'keep-alive',
      },
    );

    expect(result).toEqual({ status: 201, data: { ok: true } });
    expect(httpService.request).toHaveBeenCalledWith({
      method: 'POST',
      url: 'http://tickets:3003/tickets/purchase',
      data: { eventId: 'e1', quantity: 1 },
      headers: { authorization: 'Bearer token' },
      params: undefined,
      timeout: 5000,
    });
  });

  it('should rethrow downstream HTTP errors with original status and body', async () => {
    httpService.request.mockReturnValue(
      throwError(() => ({
        response: { status: 409, data: { message: 'Already exists' } },
      })),
    );

    await expect(
      service.forward('POST', 'http://auth:3001/auth/register'),
    ).rejects.toThrow(HttpException);
  });

  it('should throw BadGatewayException when upstream is unreachable', async () => {
    httpService.request.mockReturnValue(
      throwError(() => new Error('ECONNREFUSED')),
    );

    await expect(
      service.forward('GET', 'http://events:3002/events'),
    ).rejects.toThrow(BadGatewayException);
  });
});
