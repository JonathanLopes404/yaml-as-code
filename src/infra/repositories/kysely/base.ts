import { toError } from '@core/helpers/errors'
import type { BaseRepository } from '@core/repositories/base'
import type { Kysely, Selectable } from 'kysely'
import { ResultAsync } from 'neverthrow'
import { KyselyTransactionContext } from '@/infra/kysely/transaction/context'
import type { Database } from '@/infra/kysely/types'
import type { BaseMapper } from './base.mapper'
import { UNIQUE_VIOLATION } from './consts'
import type { Row } from './types'

/**
 * What every Kysely repository shares: `findById`, `exists`, `save` and
 * `delete`. A generated repository only says which table and mapper to use;
 * its own queries go in its methods.
 */
export abstract class KyselyBaseRepository<
  Entity extends { id?: number },
  TableName extends keyof Database,
  SaveError extends Error = never,
> implements BaseRepository<Entity, SaveError>
{
  /** Name of the entity, for messages. */
  protected abstract readonly entityName: string

  /** Table the subclass persists to, as keyed in `Database`. */
  protected abstract readonly tableName: TableName

  protected abstract readonly mapper: BaseMapper<Entity, Database[TableName]>

  /**
   * The error `save` returns when Postgres refuses a duplicate, by the name of
   * the unique constraint. The database decides, so two requests at the same
   * time cannot both pass.
   */
  protected readonly uniqueErrors: Record<string, () => SaveError> = {}

  constructor(protected readonly database: Kysely<Database>) {}

  // The table is only known at run time, so queries here are typed by row.
  // The cast back to the subclass table happens in `toEntity`.
  protected get table(): Kysely<Record<string, Row>> {
    // Inside a transaction this is the transaction, so every repository joins it.
    return KyselyTransactionContext.resolve(this.database) as unknown as Kysely<
      Record<string, Row>
    >
  }

  // `tableName` as a plain string, which is what the untyped `table` accepts.
  private get from(): string {
    return this.tableName
  }

  protected toEntity(row: Row): Entity {
    return this.mapper.toDomain(row as Selectable<Database[TableName]>)
  }

  findById(id: number): ResultAsync<Entity | null, Error> {
    return ResultAsync.fromPromise(this.selectById(id), toError)
  }

  exists(id: number): ResultAsync<boolean, Error> {
    return this.findById(id).map((entity) => entity !== null)
  }

  /** Inserts when the entity has no id yet, updates when it has one. */
  save(entity: Entity): ResultAsync<Entity, SaveError | Error> {
    const values = this.mapper.toPersistence(entity) as Row
    const saved =
      entity.id === undefined
        ? this.insert(values)
        : this.update(entity.id, values)

    return ResultAsync.fromPromise(saved, (error) => this.saveError(error))
  }

  delete(id: number): ResultAsync<void, Error> {
    return ResultAsync.fromPromise(
      this.table
        .deleteFrom(this.from)
        .where('id', '=', id)
        .execute()
        .then(() => undefined),
      toError,
    )
  }

  private async selectById(id: number): Promise<Entity | null> {
    const row = await this.table
      .selectFrom(this.from)
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirst()

    return row ? this.toEntity(row) : null
  }

  /** The error of a duplicate when the constraint is mapped, else the error as it is. */
  private saveError(error: unknown): SaveError | Error {
    const { code, constraint } = error as { code?: string; constraint?: string }
    const duplicate =
      code === UNIQUE_VIOLATION && constraint !== undefined
        ? this.uniqueErrors[constraint]
        : undefined

    return duplicate ? duplicate() : toError(error)
  }

  private async insert(values: Row): Promise<Entity> {
    const row = await this.table
      .insertInto(this.from)
      .values(values)
      .returningAll()
      .executeTakeFirstOrThrow()

    return this.toEntity(row)
  }

  private async update(id: number, values: Row): Promise<Entity> {
    const row = await this.table
      .updateTable(this.from)
      .set({ ...values, updatedAt: new Date() })
      .where('id', '=', id)
      .returningAll()
      .executeTakeFirstOrThrow()

    return this.toEntity(row)
  }
}
