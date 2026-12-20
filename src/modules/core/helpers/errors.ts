/** An error, whatever was thrown. */
export function toError(error: unknown): Error {
  return Error.isError(error) ? error : new Error(String(error))
}
