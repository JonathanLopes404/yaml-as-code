import Fastify from 'fastify'
import {
  hasZodFastifySchemaValidationErrors,
  serializerCompiler,
  validatorCompiler,
} from 'fastify-type-provider-zod'

/**
 * Builds the app without routes: the server registers them (autoload), and a
 * test registers the one it exercises.
 */
export function createApp() {
  const app = Fastify()

  // The zod schemas of the routes validate the request and type its body.
  app.setValidatorCompiler(validatorCompiler)
  app.setSerializerCompiler(serializerCompiler)

  app.setErrorHandler((error, _request, reply) => {
    if (hasZodFastifySchemaValidationErrors(error)) {
      return reply.status(400).send({ ok: false, issues: error.validation })
    }

    return reply.send(error)
  })

  return app
}
