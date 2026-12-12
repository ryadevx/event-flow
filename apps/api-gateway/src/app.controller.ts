import {
  All,
  Body,
  Controller,
  Headers,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';

import { AppService } from './app.service';
import { GatewayAuthGuard } from './auth/gateway-auth.guard';
import { ProxyRoutingService } from './proxy/proxy-routing.service';

@Controller()
export class AppController {
  constructor(
    private readonly appService: AppService,
    private readonly routingService: ProxyRoutingService,
  ) {}

  @All('*path')
  @UseGuards(GatewayAuthGuard)
  async proxy(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
    @Body() body: unknown,
    @Headers() headers: Record<string, string>,
  ) {
    const route = this.routingService.resolve(request.method, request.path);

    const forwarded = await this.appService.forward(
      route.method,
      route.targetUrl,
      body,
      this.routingService.buildForwardHeaders(request, headers),
      request.query,
    );

    response.status(forwarded.status);
    return forwarded.data;
  }
}
