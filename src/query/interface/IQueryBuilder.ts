
export interface IQueryBuilder<T extends object> {
    build(parameter: T): string;
}