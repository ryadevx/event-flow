export const PROXY_ROUTES = Symbol('PROXY_ROUTES');

export type HttpMethod = 'GET' | 'POST' | 'PATCH' | 'DELETE';

export interface ProxyRouteRule {
  prefix: string;
  upstreamBaseUrl: string;
  methods?: HttpMethod[];
  roles?: string[];
}

export function createDefaultProxyRoutes(): ProxyRouteRule[] {
  return [
    {
      prefix: '/auth',
      upstreamBaseUrl: process.env.AUTH_SERVICE_URL ?? '',
    },
    {
      prefix: '/events',
      upstreamBaseUrl: process.env.EVENTS_SERVICE_URL ?? '',
      methods: ['GET'],
    },
    {
      prefix: '/events',
      upstreamBaseUrl: process.env.EVENTS_SERVICE_URL ?? '',
      methods: ['POST', 'PATCH', 'DELETE'],
      roles: ['ORGANIZER', 'ADMIN'],
    },
    {
      prefix: '/tickets',
      upstreamBaseUrl: process.env.TICKETS_SERVICE_URL ?? '',
      methods: ['GET', 'POST'],
      roles: ['CUSTOMER', 'ADMIN'],
    },
  ];
}
