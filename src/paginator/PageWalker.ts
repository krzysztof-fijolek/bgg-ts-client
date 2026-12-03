import { BggValidationError } from "../errors";

/** What a paged endpoint tells the walker about its pages. */
export interface PageSource<TRequest, TPage, TItem> {
    readonly endpoint: string;
    /** Items per full page. */
    readonly pageSize: number;
    /** Fetches one page; goes through `query`, so every per-call guarantee applies. */
    fetchPage(request: TRequest, page: number): Promise<TPage>;
    /** The items on a page; `[]` for a page that does not exist. */
    getItems(page: TPage): TItem[];
    /** The total the page reports, if any. */
    getTotal(page: TPage): number | undefined;
}

/** `maxPages` must be a positive integer when given. Throws before any fetch. */
export function validateMaxPages(endpoint: string, maxPages: unknown): void {
    if (maxPages === undefined) return;
    if (typeof maxPages !== 'number' || !Number.isInteger(maxPages) || maxPages < 1) {
        throw new BggValidationError(endpoint, 'maxPages must be a positive integer');
    }
}

/**
 * Walks pages sequentially from `startPage`, yielding items in order. Stops
 * after an empty or short page, once the reported total is reached, or after
 * `maxPages`. The next page is fetched only when the consumer asks for it.
 */
export async function* walkPages<TRequest, TPage, TItem>(
    source: PageSource<TRequest, TPage, TItem>,
    request: TRequest,
    startPage: number,
    maxPages: number | undefined,
): AsyncGenerator<TItem, void, undefined> {
    validateMaxPages(source.endpoint, maxPages);
    for (let fetched = 0, page = startPage; maxPages === undefined || fetched < maxPages; fetched++, page++) {
        const response = await source.fetchPage(request, page);
        const items = source.getItems(response);
        yield* items;
        if (items.length < source.pageSize) return;
        const total = source.getTotal(response);
        if (total !== undefined && (page - 1) * source.pageSize + items.length >= total) return;
    }
}

/** Collects every item `iterate` would yield. */
export async function collectAll<TItem>(items: AsyncIterable<TItem>): Promise<TItem[]> {
    const all: TItem[] = [];
    for await (const item of items) all.push(item);
    return all;
}
