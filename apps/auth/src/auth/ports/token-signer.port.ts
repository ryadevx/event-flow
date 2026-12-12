export const TOKEN_SIGNER = Symbol('TOKEN_SIGNER');

export interface AuthTokenPayload {
  sub: string;
  email: string;
  role: string;
}

export interface TokenSignerPort {
  sign(payload: AuthTokenPayload): Promise<string>;
}
