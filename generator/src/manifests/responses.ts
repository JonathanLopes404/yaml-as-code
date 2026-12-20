/** The helper of `HttpResponses` that answers each status a controller may declare. */
export const RESPONSE_HELPERS: Record<string, string> = {
  '200': 'ok',
  '201': 'created',
  '400': 'badRequest',
  '404': 'notFound',
  '409': 'conflict',
}
