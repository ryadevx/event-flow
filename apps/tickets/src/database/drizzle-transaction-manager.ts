import { Inject, Injectable } from '@nestjs/common';
import {
  DATABASE_CONNECTION,
  type DbTransaction,
  type DrizzleDb,
} from './database.module';
import type {
  TransactionContext,
  TransactionManager,
} from '../tickets/ports/transaction-manager.port';

@Injectable()
export class DrizzleTransactionManager implements TransactionManager {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: DrizzleDb,
  ) {}

  runInTransaction<T>(
    work: (tx: TransactionContext) => Promise<T>,
  ): Promise<T> {
    return this.db.transaction((tx: DbTransaction) => work(tx));
  }
}
