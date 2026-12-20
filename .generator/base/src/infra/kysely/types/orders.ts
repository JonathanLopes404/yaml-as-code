// @generated. Do not edit; change the manifests in manifests/ instead.
import type { BaseTable } from '@/infra/kysely/types/base'

export interface OrdersTable extends BaseTable {
  code: string
  total: string
  note: string | null
  userId: number
}

export interface OrderTagsTable {
  orderId: number
  tagId: number
}

export interface TagsTable extends BaseTable {
  label: string
}

export interface OrdersDatabase {
  orders: OrdersTable
  orderTags: OrderTagsTable
  tags: TagsTable
}
