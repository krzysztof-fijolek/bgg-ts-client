export interface IFetcher<Q, D> {
    /**
     * API host that clients prepend to their endpoint name. Optional so that
     * third-party fetchers need not supply it; callers fall back to
     * BGG_API_BASE_URL when it is absent.
     */
    readonly baseUrl?: string;

    doFetch(query: Q): Promise<D>;
}

