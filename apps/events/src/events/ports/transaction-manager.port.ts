export const TRANSACTION_MANAGER = Symbol('TRANSACTION_MANAGER');

export interface TransactionContext {}

export interface TransactionManager {
  runInTransaction<T>(
    work: (tx: TransactionContext) => Promise<T>,
  ): Promise<T>;
}
