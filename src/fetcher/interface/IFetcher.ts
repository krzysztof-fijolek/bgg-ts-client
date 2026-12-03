import type { RequestOptions } from '../../client/dto/RequestOptions';

/** Internal: one link of the transport chain (Caching → Retrying → Throttling → Text). */
export interface IFetcher<Q, D> {
    /**
     * API host that clients prepend to their endpoint name. Optional so that
     * third-party fetchers need not supply it; callers fall back to
     * BGG_API_BASE_URL when it is absent.
     */
    readonly baseUrl?: string;

    /** `options` are the caller's per-call options; each link passes them on unchanged. */
    doFetch(query: Q, options: RequestOptions): Promise<D>;
}
