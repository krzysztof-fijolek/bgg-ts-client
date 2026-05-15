export type PaginationRequestDto<T> = {
    current: number;
    total: number;
    request: T;
}

export type ProgressResponseDto<TResponse> = {
    current: number;
    total: number;
    data: TResponse;
}
