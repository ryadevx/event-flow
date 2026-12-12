import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type {
  AuthTokenPayload,
  TokenSignerPort,
} from './ports/token-signer.port';

@Injectable()
export class JwtTokenSigner implements TokenSignerPort {
  constructor(private readonly jwtService: JwtService) {}

  sign(payload: AuthTokenPayload): Promise<string> {
    return this.jwtService.signAsync(payload);
  }
}
