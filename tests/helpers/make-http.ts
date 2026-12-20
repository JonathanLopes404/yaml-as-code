import type { FastifyReply, FastifyRequest } from 'fastify'
import { vi } from 'vitest'
import { createMock } from './create-mock'

/** A request and a reply to hand to a presenter; `reply.code` chains. */
export function makeHttp() {
  const reply = createMock<FastifyReply>()
  vi.mocked(reply.code).mockReturnValue(reply)

  const request = createMock<FastifyRequest>({
    log: createMock<FastifyRequest['log']>(),
  })

  return { request, reply }
}
