import type { FastifyReply, FastifyRequest } from 'fastify'

/** Answers for one error class, found by the name of the class. */
export type ErrorResponseHandlers = Record<
  string,
  (error: never) => FastifyReply
> & {
  /** Any error that has no handler of its own. */
  DEFAULT: (error: Error) => FastifyReply
}

/** Builds the presenter of one request: it answers through that reply. */
export type PresenterFactory<TPresenter> = (
  request: FastifyRequest,
  reply: FastifyReply,
) => TPresenter
