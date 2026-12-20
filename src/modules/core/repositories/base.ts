import type { ResultAsync } from 'neverthrow'

/**
 * Persists an entity: inserts it, or updates it when it already exists.
 * `SaveError` is what `save` returns for a duplicate, such as a taken e-mail.
 */
export interface BaseRepository<
  Entity,
  SaveError extends Error = never,
  Id = number,
> {
  findById(id: Id): ResultAsync<Entity | null, Error>

  exists(id: Id): ResultAsync<boolean, Error>

  /** Returns a new entity restored from the saved state, including its id. */
  save(entity: Entity): ResultAsync<Entity, SaveError | Error>

  delete(id: Id): ResultAsync<void, Error>
}
