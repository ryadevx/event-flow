import { jest } from '@jest/globals';
import {
  MethodNotAllowedException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import type { Request } from 'express';
import { PROXY_ROUTES, type ProxyRouteRule } from './proxy-routes.config';
import { ProxyRoutingService } from './proxy-routing.service';

describe('ProxyRoutingService', () => {
  let service: ProxyRoutingService;

  const routes: ProxyRouteRule[] = [
    { prefix: '/auth', upstreamBaseUrl: 'http://auth:3001' },
    { prefix: '/events', upstreamBaseUrl: 'http://events:3002', methods: ['GET'] },
    {
      prefix: '/events',
      upstreamBaseUrl: 'http://events:3002',
      methods: ['POST', 'PATCH', 'DELETE'],
      roles: ['ORGANIZER', 'ADMIN'],
    },
    {
      prefix: '/tickets',
      upstreamBaseUrl: 'http://tickets:3003',
      methods: ['GET', 'POST'],
      roles: ['CUSTOMER', 'ADMIN'],
    },
  ];

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProxyRoutingService,
        { provide: PROXY_ROUTES, useValue: routes },
      ],
    }).compile();

    service = module.get(ProxyRoutingService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('resolve', () => {
    it('should resolve a public GET /events route', () => {
      const result = service.resolve('GET', '/events/123');

      expect(result).toEqual({
        method: 'GET',
        targetUrl: 'http://events:3002/events/123',
        roles: undefined,
      });
    });

    it('should resolve a protected POST /events route with roles', () => {
      const result = service.resolve('post', '/events');

      expect(result).toEqual({
        method: 'POST',
        targetUrl: 'http://events:3002/events',
        roles: ['ORGANIZER', 'ADMIN'],
      });
    });

    it('should throw NotFoundException for unknown paths', () => {
      expect(() => service.resolve('GET', '/unknown')).toThrow(
        NotFoundException,
      );
    });

    it('should not match partial prefix names like /events-extra', () => {
      expect(() => service.resolve('GET', '/events-extra')).toThrow(
        NotFoundException,
      );
    });

    it('should throw MethodNotAllowedException for disallowed HTTP method', () => {
      expect(() => service.resolve('DELETE', '/tickets')).toThrow(
        MethodNotAllowedException,
      );
    });
  });

  describe('buildForwardHeaders', () => {
    it('should keep only allowed headers and append client IP', () => {
      const fakeRequest = {
        ip: '10.0.0.5',
      } as Request;

      const result = service.buildForwardHeaders(fakeRequest, {
        authorization: 'Bearer abc',
        'content-type': 'application/json',
        'x-secret-internal': 'should-not-forward',
      });

      expect(result).toEqual({
        authorization: 'Bearer abc',
        'content-type': 'application/json',
        'x-forwarded-for': '10.0.0.5',
        'x-real-ip': '10.0.0.5',
      });
    });
  });
});
