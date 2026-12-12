import 'dotenv/config';

import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { StringValue } from 'ms';

import { AuthController } from './auth/auth.controller';
import { AuthService } from './auth/auth.service';
import { JwtTokenSigner } from './auth/jwt-token-signer.service';
import { PasswordHasherService } from './auth/password-hasher.service';
import { PASSWORD_HASHER } from './auth/ports/password-hasher.port';
import { TOKEN_SIGNER } from './auth/ports/token-signer.port';
import { TRANSACTION_MANAGER } from './auth/ports/transaction-manager.port';
import { USER_REPOSITORY } from './auth/ports/user-repository.port';
import { UserRepository } from './auth/user.repository';
import { DatabaseModule } from './database/database.module';
import { DrizzleTransactionManager } from './database/drizzle-transaction-manager';
import { KafkaModule } from './messaging/kafka.module';

@Module({
  imports: [
    DatabaseModule,
    JwtModule.register({
      secret: process.env.JWT_SECRET,
      signOptions: {
        expiresIn: (process.env.JWT_EXPIRES_IN ?? '15m') as StringValue,
      },
    }),

    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 10,
      },
    ]),

    KafkaModule,
  ],

  controllers: [AuthController],

  providers: [
    AuthService,
    { provide: TRANSACTION_MANAGER, useClass: DrizzleTransactionManager },
    { provide: USER_REPOSITORY, useClass: UserRepository },
    { provide: PASSWORD_HASHER, useClass: PasswordHasherService },
    { provide: TOKEN_SIGNER, useClass: JwtTokenSigner },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule {}
