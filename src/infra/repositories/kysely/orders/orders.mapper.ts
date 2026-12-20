import { Order } from '@orders/entities/order'
import type { Insertable, Selectable } from 'kysely'
import type { OrdersTable } from '@/infra/kysely/types/orders'
import type { BaseMapper } from '@/infra/repositories/kysely/base.mapper'

export class OrdersMapper implements BaseMapper<Order, OrdersTable> {
  toDomain(row: Selectable<OrdersTable>): Order {
    return Order.restore({
      id: row.id,
      code: row.code,
      total: row.total,
      note: row.note,
      userId: row.userId,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    })
  }

  toPersistence(entity: Order): Insertable<OrdersTable> {
    return {
      code: entity.code,
      total: entity.total,
      note: entity.note,
      userId: entity.userId,
    }
  }
}
