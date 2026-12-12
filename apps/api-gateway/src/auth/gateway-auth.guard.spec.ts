import { jest } from '@jest/globals';
import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { JwtAuthGuard } from '@event-ticketing/shared';
import { ProxyRoutingService } from '../proxy/proxy-routing.service';
import { GatewayAuthGuard } from './gateway-auth.guard';

describe('GatewayAuthGuard', () => {
  let guard: GatewayAuthGuard;
  let routingService: { resolve: jest.Mock };
  let jwtAuthGuard: { canActivate: jest.Mock };

  function createContext(
    method: string,
    path: string,
    user?: { role: string },
  ): ExecutionContext {
    const request: Record<string, unknown> = { method, path, user };
    return {
      switchToHttp: () => ({
        getRequest: () => request,
      }),
    } as unknown as ExecutionContext;
  }

  beforeEach(async () => {
    routingService = { resolve: jest.fn() };
    jwtAuthGuard = { canActivate: jest.fn().mockReturnValue(true) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GatewayAuthGuard,
        { provide: ProxyRoutingService, useValue: routingService },
        { provide: JwtAuthGuard, useValue: jwtAuthGuard },
      ],
    }).compile();

    guard = module.get(GatewayAuthGuard);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should allow public routes without checking JWT', () => {
    routingService.resolve.mockReturnValue({
      method: 'GET',
      targetUrl: 'http://events:3002/events',
      roles: undefined,
    });

    const allowed = guard.canActivate(createContext('GET', '/events'));

    expect(allowed).toBe(true);
    expect(jwtAuthGuard.canActivate).not.toHaveBeenCalled();
  });

  it('should allow protected route when user has required role', () => {
    routingService.resolve.mockReturnValue({
      method: 'POST',
      targetUrl: 'http://events:3002/events',
      roles: ['ORGANIZER', 'ADMIN'],
    });

    const allowed = guard.canActivate(
      createContext('POST', '/events', { role: 'ORGANIZER' }),
    );

    expect(allowed).toBe(true);
    expect(jwtAuthGuard.canActivate).toHaveBeenCalledTimes(1);
  });

  it('should throw ForbiddenException when user role is not allowed', () => {
    routingService.resolve.mockReturnValue({
      method: 'POST',
      targetUrl: 'http://events:3002/events',
      roles: ['ORGANIZER', 'ADMIN'],
    });

    expect(() =>
      guard.canActivate(createContext('POST', '/events', { role: 'CUSTOMER' })),
    ).toThrow(ForbiddenException);
  });
});
