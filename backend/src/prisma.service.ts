import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { MetricsService } from './metrics/metrics.service';
import {
  createSoftDeleteMiddleware,
  createOptimisticLockingMiddleware,
  createTenantMiddleware,
  type MiddlewareParams,
} from './infrastructure/prisma/middleware';

type PrismaServiceOptions = {
  adapter: Prisma.PrismaClientOptions['adapter'];
  log: Prisma.LogDefinition[];
};

@Injectable()
export class PrismaService
  extends PrismaClient<PrismaServiceOptions>
  implements OnModuleInit, OnModuleDestroy {
  constructor(private metrics?: MetricsService) {
    const connectionString =
      process.env.DATABASE_URL ??
      'postgresql://postgres:postgres@localhost:5432/vardiyasystem';
    super({
      adapter: new PrismaPg({ connectionString }),
      log: [
        { emit: 'event', level: 'query' },
        { emit: 'stdout', level: 'error' },
        { emit: 'stdout', level: 'warn' },
      ] as Prisma.LogDefinition[],
    });

    this.$on('query', (event) => {
      const e = event as {
        query: string;
        params: string;
        duration: number;
        timestamp: Date;
      };

      const model = this.inferModel(e.query);
      const action = this.inferAction(e.query);

      this.metrics?.recordDbQuery(model, action, e.duration);
    });

    // Prisma 7 removed `$use`. The existing three middleware units are adapted
    // to a single `$extends({ query })` extension with the original ordering:
    // tenant isolation -> soft delete -> optimistic locking.
    const extended = this.$extends({
      query: {
        $allModels: {
          async $allOperations({ model, operation, args, query }) {
            const params: MiddlewareParams = { model, action: operation, args };
            const chain = [
              createTenantMiddleware(),
              createSoftDeleteMiddleware(),
              createOptimisticLockingMiddleware(),
            ];
            let index = 0;

            const runChain = async (current: MiddlewareParams): Promise<unknown> => {
              if (index < chain.length) {
                return chain[index++](current, runChain);
              }

              // Soft delete rewrites findUnique->findFirst and delete->update.
              // A query callback is bound to the original operation, so a
              // rewritten operation is dispatched through the extended client
              // (which re-runs the chain for the new operation).
              if (current.action !== operation) {
                const delegateName = model
                  ? model.charAt(0).toLowerCase() + model.slice(1)
                  : '';
                const delegates = extended as unknown as Record<
                  string,
                  Record<string, (args: unknown) => Promise<unknown>>
                >;
                const rewritten = delegates[delegateName]?.[current.action];
                if (!rewritten) {
                  throw new Error(
                    `Unsupported Prisma middleware rewrite: ${model}.${current.action}`,
                  );
                }
                return rewritten(current.args);
              }

              return query(current.args as never);
            };

            return runChain(params);
          },
        },
      },
    });

    // All consumers inject PrismaService and call model delegates on it. Proxy
    // delegation makes those calls hit the extended client while lifecycle and
    // helper methods keep resolving on this instance.
    return new Proxy(this, {
      get(target, property, receiver) {
        if (property in extended) {
          const value = (extended as unknown as Record<PropertyKey, unknown>)[property];
          if (value !== undefined) {
            return typeof value === 'function' ? value.bind(extended) : value;
          }
        }
        return Reflect.get(target, property, receiver);
      },
    });
  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }

  private inferModel(query: string): string {
    const tables: Record<string, string> = {
      'DeviceIncident': 'device_incident',
      'DeviceStatus': 'device_status',
      'ScheduleAssignment': 'schedule_assignment',
      'ScheduleSnapshot': 'schedule_snapshot',
      'ScheduleHistory': 'schedule_history',
      'SwapRequest': 'swap_request',
      'Notification': 'notification',
      'Attendance': 'attendance',
      'AuditLog': 'audit_log',
      'ShiftTask': 'shift_task',
      'HandoverNote': 'handover_note',
      'PushSubscription': 'push_subscription',
      'AuthAttempt': 'auth_attempt',
      'AuthSession': 'auth_session',
      'EditLock': 'edit_lock',
      'Presence': 'presence',
      'ConcurrencyLock': 'concurrency_lock',
      'EventLog': 'event_log',
    };

    const lower = query.toLowerCase();
    for (const [label, table] of Object.entries(tables)) {
      if (lower.includes(table)) return label;
    }

    for (const prefix of ['device', 'schedule', 'user', 'unit', 'organization', 'shift']) {
      if (lower.includes(prefix)) return prefix.charAt(0).toUpperCase() + prefix.slice(1);
    }

    return 'Other';
  }

  private inferAction(query: string): string {
    const lower = query.trimStart().toLowerCase();
    if (lower.startsWith('select') || lower.startsWith('with')) return 'findMany';
    if (lower.startsWith('insert')) return 'create';
    if (lower.startsWith('update')) return 'update';
    if (lower.startsWith('delete')) return 'delete';
    if (lower.startsWith('begin') || lower.startsWith('commit') || lower.startsWith('rollback')) return 'transaction';
    return 'other';
  }
}
