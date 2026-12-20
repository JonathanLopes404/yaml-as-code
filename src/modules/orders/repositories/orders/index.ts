import type { BaseRepository } from '@core/repositories/base'
import type { LinkOrderTagsDTO } from '@orders/dtos/link-order-tags'
import type { Order } from '@orders/entities/order'
import type { OrderCodeAlreadyInUse } from '@orders/errors/order-code-already-in-use'
import type { TagNotFound } from '@orders/errors/tag-not-found'
import type { ResultAsync } from 'neverthrow'

export const OrdersRepositoryToken = Symbol('OrdersRepository')

/** Persistence of orders and of their tags. */
export interface OrdersRepository
  extends BaseRepository<Order, OrderCodeAlreadyInUse> {
  /** Put tags on an order; a tag that is already on it is kept. */
  linkTags(input: LinkOrderTagsDTO): ResultAsync<void, TagNotFound | Error>
}
