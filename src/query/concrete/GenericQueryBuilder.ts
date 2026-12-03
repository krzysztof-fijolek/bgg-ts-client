import { IQueryBuilder } from "../interface";

const encode = (value: unknown): string =>
    Array.isArray(value)
        ? value.map(item => encodeURIComponent(String(item))).join(",")
        : encodeURIComponent(String(value));

export class GenericQueryBuilder<T extends object> implements IQueryBuilder<T> {
    build(parameter: any): string {
      return Object.keys(parameter)
        // An empty array is dropped like undefined, rather than sent as `key=`.
        .filter(property => {
            const value = parameter[property];
            return value !== null && value !== undefined && !(Array.isArray(value) && value.length === 0);
        })
        .map(property => `${property}=${encode(parameter[property])}`)
        .join("&");
    }
}
