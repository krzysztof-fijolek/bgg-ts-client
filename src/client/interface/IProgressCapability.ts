import { QueryOptions, ProgressResponseDto } from "../dto";

export interface IProgressCapability<T extends object, TResponse> {
    progressHandler?: (progress: ProgressResponseDto<TResponse>) => void;
    queryWithProgress(request: T, progressOptions?: QueryOptions, progressHandler?: (progress: ProgressResponseDto<TResponse>) => void): Promise<void>;
}
