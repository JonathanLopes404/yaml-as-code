import { toError } from '@core/helpers/errors'
import type { LinkOrderTagsDTO } from '@orders/dtos/link-order-tags'
import type { Order } from '@orders/entities/order'
import { OrderCodeAlreadyInUse } from '@orders/errors/order-code-already-in-use'
import { TagNotFound } from '@orders/errors/tag-not-found'
import type { OrdersRepository } from '@orders/repositories/orders'
import type { Kysely } from 'kysely'
import { ResultAsync } from 'neverthrow'
import { inject, injectable } from 'tsyringe'
import { DatabaseToken } from '@/infra/kysely/database'
import type { Database } from '@/infra/kysely/types'
import { KyselyBaseRepository } from '@/infra/repositories/kysely/base'
import { FOREIGN_KEY_VIOLATION } from '@/infra/repositories/kysely/consts'
import { OrdersMapper } from '@/infra/repositories/kysely/orders/orders.mapper'

/** Persistence of orders and of their tags. */
@injectable()
export class KyselyOrdersRepository
  extends KyselyBaseRepository<Order, 'orders.orders', OrderCodeAlreadyInUse>
  implements OrdersRepository
{
  protected readonly entityName = 'Order'
  protected readonly tableName = 'orders.orders'
  protected readonly mapper = new OrdersMapper()
  protected readonly uniqueErrors = {
    orders_code_key: () => new OrderCodeAlreadyInUse(),
  }

  constructor(@inject(DatabaseToken) database: Kysely<Database>) {
    super(database)
  }

  linkTags(input: LinkOrderTagsDTO): ResultAsync<void, TagNotFound | Error> {
    const rows = input.tagIds.map((tagId) => ({
      orderId: input.orderId,
      tagId,
    }))

    const insert = async () => {
      if (rows.length === 0) {
        return
      }

      await this.table
        .insertInto('orders.orderTags')
        .values(rows)
        .onConflict((conflict) => conflict.doNothing())
        .execute()
    }

    return ResultAsync.fromPromise(insert(), (error) => {
      // a foreign key points at a tag that does not exist
      if ((error as { code?: string }).code === FOREIGN_KEY_VIOLATION) {
        return new TagNotFound()
      }

      return toError(error)
    })
  }
}
