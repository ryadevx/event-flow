import { Global, Inject, Module, type OnModuleDestroy } from '@nestjs/common';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

export const DATABASE_POOL = Symbol('DATABASE_POOL');
export const DATABASE_CONNECTION = Symbol('DATABASE_CONNECTION');

export type DrizzleDb = NodePgDatabase;
export type DbTransaction = Parameters<Parameters<DrizzleDb['transaction']>[0]>[0];

@Global()
@Module({
  providers: [
    {
      provide: DATABASE_POOL,
      useFactory: () =>
        new Pool({
          connectionString: process.env.DATABASE_URL,
        }),
    },
    {
      provide: DATABASE_CONNECTION,
      useFactory: (pool: Pool): DrizzleDb => drizzle(pool),
      inject: [DATABASE_POOL],
    },
  ],
  exports: [DATABASE_CONNECTION],
})
export class DatabaseModule implements OnModuleDestroy {
  constructor(
    @Inject(DATABASE_POOL)
    private readonly pool: Pool,
  ) {}

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }
}
