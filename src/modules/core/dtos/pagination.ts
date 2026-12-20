import type { z } from 'zod'
import type { paginationSchema } from '@/infra/zod/schemas/core/pagination'

/** Page number and page size of a paginated listing. */
export type PaginationDTO = z.infer<typeof paginationSchema>
