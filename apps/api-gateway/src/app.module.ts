import 'dotenv/config';

import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { JwtModule } from '@nestjs/jwt';
import { JwtAuthGuard } from '@event-ticketing/shared';

import { AppController } from './app.controller';
import { AppService } from './app.service';
import { GatewayAuthGuard } from './auth/gateway-auth.guard';
import {
  createDefaultProxyRoutes,
  PROXY_ROUTES,
} from './proxy/proxy-routes.config';
import { ProxyRoutingService } from './proxy/proxy-routing.service';

@Module({
  imports: [
    HttpModule,

    JwtModule.register({
      secret: process.env.JWT_SECRET,
    }),
  ],

  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: PROXY_ROUTES,
      useFactory: createDefaultProxyRoutes,
    },
    ProxyRoutingService,
    GatewayAuthGuard,
    JwtAuthGuard,
  ],
})
export class AppModule {}
