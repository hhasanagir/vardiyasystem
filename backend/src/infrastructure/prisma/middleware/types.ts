/**
 * Prisma 7 removed `$use` and the `Prisma.Middleware*` types. These local
 * shapes keep the middleware units (and their regression tests) independent
 * of the client version; `prisma.service.ts` adapts them to a
 * `$extends({ query })` client extension.
 */
export interface MiddlewareParams {
  model?: string;
  action: string;
  args?: unknown;
}

export type MiddlewareNext = (params: MiddlewareParams) => Promise<unknown>;

export type PrismaMiddleware = (
  params: MiddlewareParams,
  next: MiddlewareNext,
) => Promise<unknown>;
