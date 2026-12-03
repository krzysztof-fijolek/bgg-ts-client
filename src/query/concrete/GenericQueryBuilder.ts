import { IQueryBuilder } from "../interface";

const encode = (value: unknown): string =>
    Array.isArray(value)
        ? value.map(item => encodeURIComponent(String(item))).join(",")
        : encodeURIComponent(String(value));

export class GenericQueryBuilder<T extends object> implements IQueryBuilder<T> {
    build(parameter: any): string {
      return Object.keys(parameter)
        .filter(property => parameter[property] !== null && parameter[property] !== undefined)
        .map(property => `${property}=${encode(parameter[property])}`)
        .join("&");
    }
}
