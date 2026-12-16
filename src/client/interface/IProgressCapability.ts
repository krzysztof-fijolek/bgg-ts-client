import type { ProgressOptions } from "../dto/RequestOptions";
import type { ProgressResponseDto } from "../dto/PaginationDto";

export interface IProgressCapability<T extends object, TResponse> {
    queryWithProgress(request: T, options?: ProgressOptions, onProgress?: (progress: ProgressResponseDto<TResponse>) => void): Promise<void>;
}
