import { vi } from 'vitest'

/**
 * A test double of an interface. Every method the code under test touches is a
 * `vi.fn()`, created the first time it is read, so a test only declares the
 * methods it cares about. Pass `overrides` to start with real behavior.
 */
export function createMock<T extends object>(overrides: Partial<T> = {}): T {
  const members: Record<PropertyKey, unknown> = { ...overrides }

  return new Proxy(members, {
    get(target, property) {
      // Not a thenable: `await mock` must not wait for a `then` call.
      if (property === 'then') {
        return undefined
      }

      target[property] ??= vi.fn()

      return target[property]
    },
  }) as T
}
