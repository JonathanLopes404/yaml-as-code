import { OrdersRepositoryToken } from '@orders/repositories/orders'
import { container } from 'tsyringe'
import { KyselyOrdersRepository } from '@/infra/repositories/kysely/orders/orders'

container.register(OrdersRepositoryToken, { useClass: KyselyOrdersRepository })
