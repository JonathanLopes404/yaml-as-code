export interface PaginatedData<T> {
  data: T[]
  pagination: {
    currentPage: number
    pageSize: number
    hasNextPage: boolean
  }
}

export interface PaginationParams {
  page: number
  pageSize: number
}
