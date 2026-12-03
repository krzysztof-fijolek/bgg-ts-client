export interface IResponseParser<Q, D> {
    options: any;

    /** `context.url` is the request URL, used when the body is a BGG `<errors>` reply. */
    parseResponse(response: Q, context?: { url?: string }): Promise<D>;
}
