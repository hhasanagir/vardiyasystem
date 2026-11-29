import type { PrismaMiddleware } from './types';

const VERSIONED_MODELS = new Set([
  'Schedule', 'Assignment', 'Personnel',
]);

export function createOptimisticLockingMiddleware(): PrismaMiddleware {
  return async (params, next): Promise<unknown> => {
    const modelName = params.model as string;
    if (!modelName || !VERSIONED_MODELS.has(modelName)) {
      return next(params);
    }

    if (params.action === 'update') {
      const args = (params.args ?? {}) as {
        where?: Record<string, unknown>;
        data?: Record<string, unknown>;
      };
      params.args = args;
      const whereVersion = args.where?.version;
      if (whereVersion !== undefined) {
        args.data = { ...(args.data ?? {}), version: { increment: 1 } };
      }
    }

    return next(params);
  };
}
