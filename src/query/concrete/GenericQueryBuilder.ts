import { IQueryBuilder } from "../interface";

export class GenericQueryBuilder<T extends object> implements IQueryBuilder<T> {
    build(parameter: any): string {
      return Object.keys(parameter)
        .filter(property => parameter[property] !== null && parameter[property] !== undefined && typeof parameter[property] !== 'undefined')
        .map(property => {
          const value = parameter[property].toString();
          return `${property}=${value}`;
        })
        .join("&");
    }
}
