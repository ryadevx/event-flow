import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import {
  DATABASE_CONNECTION,
  type DbTransaction,
  type DrizzleDb,
} from '../database/database.module';
import { users } from '../database/schema';
import type { TransactionContext } from './ports/transaction-manager.port';
import type {
  RegisteredUserRecord,
  UserCredentialRecord,
  UserRepositoryPort,
} from './ports/user-repository.port';

@Injectable()
export class UserRepository implements UserRepositoryPort {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: DrizzleDb,
  ) {}

  async createIfEmailAvailable(
    txContext: TransactionContext,
    data: { email: string; passwordHash: string; role: string },
  ): Promise<RegisteredUserRecord | null> {
    const tx = txContext as DbTransaction;
    const [user] = await tx
      .insert(users)
      .values(data)
      .onConflictDoNothing({ target: users.email })
      .returning({
        id: users.id,
        email: users.email,
        role: users.role,
        createdAt: users.createdAt,
      });

    return user ?? null;
  }

  async findByEmail(email: string): Promise<UserCredentialRecord | null> {
    const [user] = await this.db
      .select({
        id: users.id,
        email: users.email,
        role: users.role,
        passwordHash: users.passwordHash,
      })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    return user ?? null;
  }
}
