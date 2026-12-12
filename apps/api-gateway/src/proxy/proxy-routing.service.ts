import {
  Inject,
  Injectable,
  MethodNotAllowedException,
  NotFoundException,
} from '@nestjs/common';
import type { Request } from 'express';
import {
  PROXY_ROUTES,
  type HttpMethod,
  type ProxyRouteRule,
} from './proxy-routes.config';

const ALLOWED_METHODS: ReadonlySet<string> = new Set([
  'GET',
  'POST',
  'PATCH',
  'DELETE',
]);

const ALLOWED_FORWARD_HEADERS = [
  'authorization',
  'content-type',
  'idempotency-key',
  'x-forwarded-for',
  'x-real-ip',
];

export interface ResolvedProxyRoute {
  method: HttpMethod;
  targetUrl: string;
  roles?: string[];
}

@Injectable()
export class ProxyRoutingService {
  constructor(
    @Inject(PROXY_ROUTES)
    private readonly routes: ProxyRouteRule[],
  ) {}

  resolve(method: string, path: string): ResolvedProxyRoute {
    const normalizedMethod = method.toUpperCase();
    const prefixMatches = this.routes
      .filter((rule) => path === rule.prefix || path.startsWith(`${rule.prefix}/`))
      .sort((a, b) => b.prefix.length - a.prefix.length);

    if (!prefixMatches.length) {
      throw new NotFoundException('Route not found');
    }

    const bestPrefix = prefixMatches[0].prefix;
    const candidates = prefixMatches.filter((r) => r.prefix === bestPrefix);

    const matchedRule = candidates.find(
      (rule) =>
        ALLOWED_METHODS.has(normalizedMethod) &&
        (!rule.methods || rule.methods.includes(normalizedMethod as HttpMethod)),
    );

    if (!matchedRule) {
      throw new MethodNotAllowedException(
        `Method ${normalizedMethod} not allowed for ${path}`,
      );
    }

    return {
      method: normalizedMethod as HttpMethod,
      targetUrl: `${matchedRule.upstreamBaseUrl}${path}`,
      roles: matchedRule.roles,
    };
  }

  buildForwardHeaders(
    request: Request,
    headers: Record<string, string>,
  ): Record<string, string> {
    const filtered: Record<string, string> = {};

    for (const key of ALLOWED_FORWARD_HEADERS) {
      if (headers[key]) {
        filtered[key] = headers[key];
      }
    }

    const clientIp = request.ip || request.socket?.remoteAddress;
    if (clientIp) {
      filtered['x-forwarded-for'] = headers['x-forwarded-for']
        ? `${headers['x-forwarded-for']}, ${clientIp}`
        : clientIp;
      filtered['x-real-ip'] = clientIp;
    }

    return filtered;
  }
}
