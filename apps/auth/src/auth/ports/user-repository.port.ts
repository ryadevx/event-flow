import type { TransactionContext } from './transaction-manager.port';

export const USER_REPOSITORY = Symbol('USER_REPOSITORY');

export interface RegisteredUserRecord {
  id: string;
  email: string;
  role: string;
  createdAt: Date;
}

export interface UserCredentialRecord {
  id: string;
  email: string;
  role: string;
  passwordHash: string;
}

export interface UserRepositoryPort {
  createIfEmailAvailable(
    tx: TransactionContext,
    data: { email: string; passwordHash: string; role: string },
  ): Promise<RegisteredUserRecord | null>;

  findByEmail(email: string): Promise<UserCredentialRecord | null>;
}
