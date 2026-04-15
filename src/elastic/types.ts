export type ElasticFieldType =
  | "keyword"
  | "text"
  | "integer"
  | "float"
  | "boolean"
  | "date";

export type RefreshPolicy = "true" | "false" | "wait_for";

export type ScalarFromFieldType<T extends ElasticFieldType> = T extends "keyword" | "text"
  ? string
  : T extends "integer" | "float"
    ? number
    : T extends "boolean"
      ? boolean
      : T extends "date"
        ? Date
        : never;

export interface FieldDefinition<T extends ElasticFieldType = ElasticFieldType> {
  type: T;
  optional?: boolean;
  analyzer?: string;
  index?: boolean;
}

export type SchemaFields = Record<string, FieldDefinition>;

export type OptionalKeys<T extends SchemaFields> = {
  [K in keyof T]: T[K]["optional"] extends true ? K : never;
}[keyof T];

export type RequiredKeys<T extends SchemaFields> = Exclude<keyof T, OptionalKeys<T>>;

export type InferDocument<T extends SchemaFields> = {
  [K in RequiredKeys<T>]: ScalarFromFieldType<T[K]["type"]>;
} & {
  [K in OptionalKeys<T>]?: ScalarFromFieldType<T[K]["type"]>;
};

export type PrimitiveFromFieldDefinition<T extends FieldDefinition> = ScalarFromFieldType<T["type"]>;

export type StringFilter = {
  equals?: string;
  contains?: string;
  startsWith?: string;
  endsWith?: string;
  in?: string[];
  notIn?: string[];
};

export type NumberFilter = {
  equals?: number;
  gt?: number;
  gte?: number;
  lt?: number;
  lte?: number;
  in?: number[];
};

export type BooleanFilter = {
  equals?: boolean;
};

export type DateFilter = {
  equals?: Date | string;
  gt?: Date | string;
  gte?: Date | string;
  lt?: Date | string;
  lte?: Date | string;
  in?: Array<Date | string>;
};

type FilterByPrimitive<T> = T extends string
  ? string | StringFilter
  : T extends number
    ? number | NumberFilter
    : T extends boolean
      ? boolean | BooleanFilter
      : T extends Date
        ? Date | string | DateFilter
        : never;

export type WhereInput<T extends Record<string, unknown>> = {
  [K in keyof T]?: FilterByPrimitive<T[K]>;
} & {
  AND?: Array<WhereInput<T>>;
  OR?: Array<WhereInput<T>>;
  NOT?: Array<WhereInput<T>>;
  id?: string | StringFilter;
};

export type SortOrder = "asc" | "desc";

export type SortInput<T extends Record<string, unknown>> = {
  [K in keyof T]?: SortOrder;
};

export interface SearchHit<T extends Record<string, unknown>> {
  id: string;
  score: number | null;
  source: T;
}

export interface SearchResult<T extends Record<string, unknown>> {
  took: number;
  total: number;
  hits: Array<SearchHit<T>>;
}
