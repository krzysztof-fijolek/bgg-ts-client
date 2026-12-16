import { ThingType } from "./ThingType";

export type PlaysSubtype = Exclude<ThingType, 'rpgissue'>;
