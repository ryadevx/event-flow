import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { JwtAuthGuard } from '@event-ticketing/shared';
import type { Request } from 'express';
import { ProxyRoutingService } from '../proxy/proxy-routing.service';

@Injectable()
export class GatewayAuthGuard implements CanActivate {
  constructor(
    private readonly routingService: ProxyRoutingService,
    private readonly jwtAuthGuard: JwtAuthGuard,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request & { user?: { role: string } }>();
    const route = this.routingService.resolve(request.method, request.path);

    if (!route.roles?.length) {
      return true;
    }

    this.jwtAuthGuard.canActivate(context);

    const user = request.user;
    if (!user || !route.roles.includes(user.role)) {
      throw new ForbiddenException('Insufficient permissions');
    }

    return true;
  }
}
