import { Prisma } from '@prisma/client';
import type { MiddlewareParams, PrismaMiddleware } from './types';

const SOFT_DELETABLE_MODELS = new Set([
  'NotificationRecipient',
]);

type MutableArgs = {
  where?: Record<string, unknown>;
  data?: Record<string, unknown>;
  [key: string]: unknown;
};

function argsOf(params: MiddlewareParams): MutableArgs {
  const args = (params.args ?? {}) as MutableArgs;
  params.args = args;
  return args;
}

/**
 * Models that soft-delete but have no `updatedAt` column. Injecting one produced
 * a PrismaClientValidationError, so every delete/deleteMany against such a model
 * failed. The set is derived from the generated DMMF so it stays correct when the
 * schema changes.
 */
function withoutUpdatedAt(models: ReadonlySet<string>): ReadonlySet<string> {
  try {
    const datamodel = Prisma.dmmf.datamodel;
    if (ArrayModelGuard(datamodel)) {
      return new Set(
        [...models].filter((name) => {
          const model = datamodel.models.find((m) => m.name === name);
          return Boolean(model) && !model!.fields.some((f) => f.name === 'updatedAt');
        }),
      );
    }
  } catch {
    // Fall back to the empty set: never inject a column we cannot verify.
  }
  return new Set<string>();
}

function ArrayModelGuard(datamodel: unknown): datamodel is { models: Array<{ name: string; fields: Array<{ name: string }> }> } {
  return typeof datamodel === 'object'
    && datamodel !== null
    && Array.isArray((datamodel as { models?: unknown }).models);
}

const MODELS_WITHOUT_UPDATED_AT = withoutUpdatedAt(SOFT_DELETABLE_MODELS);

export function createSoftDeleteMiddleware(): PrismaMiddleware {
  return async (params, next): Promise<unknown> => {
    const modelName = params.model as string;
    if (!modelName || !SOFT_DELETABLE_MODELS.has(modelName)) {
      return next(params);
    }

    const softDeleteData = () => (
      MODELS_WITHOUT_UPDATED_AT.has(modelName)
        ? { deletedAt: new Date() }
        : { deletedAt: new Date(), updatedAt: new Date() }
    );

    if (params.action === 'findUnique') {
      params.action = 'findFirst';
      const args = argsOf(params);
      params.args = {
        ...args,
        where: { ...(args.where ?? {}), deletedAt: null },
      };
    }

    if (params.action === 'findMany' || params.action === 'findFirst') {
      const args = argsOf(params);
      if (!args.where) args.where = {};
      if (args.where.deletedAt === undefined) {
        args.where.deletedAt = null;
      }
    }

    if (params.action === 'update' || params.action === 'updateMany') {
      const args = argsOf(params);
      if (!args.where) args.where = {};
      if (args.where.deletedAt === undefined) {
        args.where.deletedAt = null;
      }
    }

    if (params.action === 'delete') {
      params.action = 'update';
      const args = argsOf(params);
      params.args = {
        ...args,
        data: { ...(args.data ?? {}), ...softDeleteData() },
      };
    }

    if (params.action === 'deleteMany') {
      params.action = 'updateMany';
      params.args = { ...argsOf(params), data: softDeleteData() };
    }

    return next(params);
  };
}
