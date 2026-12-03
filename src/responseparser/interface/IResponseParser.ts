/** Context for one parse. Internal. */
export interface ParseContext {
    /** The request URL, used in the error for a BGG `<errors>` reply. */
    url?: string;
    /** The credentials the request carried: masked out of every error built from the body. */
    secrets?: ReadonlyArray<string | undefined>;
    /**
     * The root element the endpoint answers with (`items`, `plays`, `guild`, …).
     * When set, a body with any other root rejects instead of parsing to an
     * empty result.
     */
    root?: string;
    /** A root `<error>` means "not found" for this endpoint (thread, guild): it parses instead of rejecting. */
    errorRootIsNotFound?: boolean;
}

export interface IResponseParser<Q, D> {
    options: any;

    parseResponse(response: Q, context?: ParseContext): Promise<D>;
}
