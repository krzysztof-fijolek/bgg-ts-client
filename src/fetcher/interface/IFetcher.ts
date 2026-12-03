import type { RequestOptions } from '../../client/dto/RequestOptions';

/** A fetched body whose side effects (a cache write) wait until the caller accepts it. Internal. */
export interface DeferredFetch<D> {
    body: D;
    /** Keeps the body (for example in the cache). Call it once the body has been parsed and accepted. */
    commit(): void;
}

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

    /**
     * Optional: like `doFetch`, but anything kept from the body (a cache
     * write) waits for `commit()`. The endpoint client commits only a body
     * that parsed as the endpoint's data, so the cache never needs to parse.
     */
    doFetchDeferred?(query: Q, options: RequestOptions): Promise<DeferredFetch<D>>;
}
