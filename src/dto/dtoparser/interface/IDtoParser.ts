export interface IDtoParser<TResponse> {
    parse(parsedXml: any): TResponse;
}
