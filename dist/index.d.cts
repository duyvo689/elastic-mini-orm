type ElasticFieldType = "keyword" | "text" | "integer" | "float" | "boolean" | "date";
type RefreshPolicy = "true" | "false" | "wait_for";
type ScalarFromFieldType<T extends ElasticFieldType> = T extends "keyword" | "text" ? string : T extends "integer" | "float" ? number : T extends "boolean" ? boolean : T extends "date" ? Date : never;
interface FieldDefinition<T extends ElasticFieldType = ElasticFieldType> {
    type: T;
    optional?: boolean;
    analyzer?: string;
    index?: boolean;
}
type SchemaFields = Record<string, FieldDefinition>;
type OptionalKeys<T extends SchemaFields> = {
    [K in keyof T]: T[K]["optional"] extends true ? K : never;
}[keyof T];
type RequiredKeys<T extends SchemaFields> = Exclude<keyof T, OptionalKeys<T>>;
type InferDocument<T extends SchemaFields> = {
    [K in RequiredKeys<T>]: ScalarFromFieldType<T[K]["type"]>;
} & {
    [K in OptionalKeys<T>]?: ScalarFromFieldType<T[K]["type"]>;
};
type PrimitiveFromFieldDefinition<T extends FieldDefinition> = ScalarFromFieldType<T["type"]>;
type StringFilter = {
    equals?: string;
    contains?: string;
    startsWith?: string;
    endsWith?: string;
    in?: string[];
    notIn?: string[];
};
type NumberFilter = {
    equals?: number;
    gt?: number;
    gte?: number;
    lt?: number;
    lte?: number;
    in?: number[];
};
type BooleanFilter = {
    equals?: boolean;
};
type DateFilter = {
    equals?: Date | string;
    gt?: Date | string;
    gte?: Date | string;
    lt?: Date | string;
    lte?: Date | string;
    in?: Array<Date | string>;
};
type FilterByPrimitive<T> = T extends string ? string | StringFilter : T extends number ? number | NumberFilter : T extends boolean ? boolean | BooleanFilter : T extends Date ? Date | string | DateFilter : never;
type WhereInput<T extends Record<string, unknown>> = {
    [K in keyof T]?: FilterByPrimitive<T[K]>;
} & {
    AND?: Array<WhereInput<T>>;
    OR?: Array<WhereInput<T>>;
    NOT?: Array<WhereInput<T>>;
    id?: string | StringFilter;
};
type SortOrder = "asc" | "desc";
type SortInput<T extends Record<string, unknown>> = {
    [K in keyof T]?: SortOrder;
};
interface SearchHit<T extends Record<string, unknown>> {
    id: string;
    score: number | null;
    source: T;
}
interface SearchResult<T extends Record<string, unknown>> {
    took: number;
    total: number;
    hits: Array<SearchHit<T>>;
}

interface ElasticClientOptions {
    node: string;
    apiKey?: string;
    username?: string;
    password?: string;
    headers?: Record<string, string>;
}
type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD";
declare class ElasticClient {
    private readonly node;
    private readonly headers;
    constructor(options: ElasticClientOptions);
    request<T = unknown>(method: HttpMethod, path: string, body?: unknown, params?: Record<string, string | number | boolean>): Promise<T>;
    createIndex(index: string, body: {
        settings?: Record<string, unknown>;
        mappings?: Record<string, unknown>;
    }): Promise<unknown>;
    deleteIndex(index: string): Promise<unknown>;
    indexExists(index: string): Promise<boolean>;
    indexDocument<T extends Record<string, unknown>>(index: string, document: T, options?: {
        id?: string;
        refresh?: RefreshPolicy;
    }): Promise<unknown>;
    updateDocument<T extends Record<string, unknown>>(index: string, id: string, partial: Partial<T>, refresh?: RefreshPolicy): Promise<unknown>;
    deleteDocument(index: string, id: string, refresh?: RefreshPolicy): Promise<unknown>;
    getDocument<T extends Record<string, unknown>>(index: string, id: string): Promise<{
        _id: string;
        found: boolean;
        _source?: T;
    }>;
    search<T extends Record<string, unknown>>(index: string, body: Record<string, unknown>, params?: Record<string, string | number | boolean>): Promise<{
        took: number;
        hits: {
            total: number | {
                value: number;
                relation: string;
            };
            hits: Array<{
                _id: string;
                _score: number | null;
                _source: T;
            }>;
        };
    }>;
}

interface ElasticSchema<TFields extends SchemaFields> {
    index: string;
    fields: TFields;
    settings?: Record<string, unknown>;
}
type FieldOption = {
    optional?: boolean;
    analyzer?: string;
    index?: boolean;
};
declare const t: {
    keyword: (options?: FieldOption) => FieldDefinition<"keyword">;
    text: (options?: FieldOption) => FieldDefinition<"text">;
    integer: (options?: FieldOption) => FieldDefinition<"integer">;
    float: (options?: FieldOption) => FieldDefinition<"float">;
    boolean: (options?: FieldOption) => FieldDefinition<"boolean">;
    date: (options?: FieldOption) => FieldDefinition<"date">;
};
declare const defineSchema: <TFields extends SchemaFields>(schema: ElasticSchema<TFields>) => ElasticSchema<TFields>;
declare const createMappings: <TFields extends SchemaFields>(schema: ElasticSchema<TFields>) => {
    mappings: {
        properties: Record<string, Record<string, unknown>>;
    };
};

type WithId<T extends Record<string, unknown>> = T & {
    id: string;
};
type FindManyArgs<T extends Record<string, unknown>> = {
    where?: WhereInput<T>;
    take?: number;
    skip?: number;
    orderBy?: SortInput<T> | Array<SortInput<T>>;
};
type RawSearchArgs = {
    query: Record<string, unknown>;
    take?: number;
    skip?: number;
    sort?: Record<string, unknown>;
};
interface ElasticModel<TDoc extends Record<string, unknown>> {
    createIndex(options?: {
        ifNotExists?: boolean;
        recreate?: boolean;
    }): Promise<void>;
    create(args: {
        data: TDoc;
        id?: string;
        refresh?: RefreshPolicy;
    }): Promise<WithId<TDoc>>;
    index(args: {
        data: TDoc;
        id?: string;
        refresh?: RefreshPolicy;
    }): Promise<WithId<TDoc>>;
    update(args: {
        where: {
            id: string;
        };
        data: Partial<TDoc>;
        refresh?: RefreshPolicy;
    }): Promise<WithId<TDoc>>;
    delete(args: {
        where: {
            id: string;
        };
        refresh?: RefreshPolicy;
    }): Promise<{
        id: string;
    }>;
    findUnique(args: {
        where: {
            id: string;
        };
    }): Promise<WithId<TDoc> | null>;
    findMany(args?: FindManyArgs<TDoc>): Promise<Array<WithId<TDoc>>>;
    search(args: RawSearchArgs): Promise<SearchResult<TDoc>>;
}
declare const createModel: <TFields extends SchemaFields>(client: ElasticClient, schema: ElasticSchema<TFields>) => ElasticModel<InferDocument<TFields>>;
type InferModelDocument<TSchema extends ElasticSchema<SchemaFields>> = InferDocument<TSchema["fields"]>;
type InferFieldValue<TSchema extends ElasticSchema<SchemaFields>, TField extends keyof TSchema["fields"]> = PrimitiveFromFieldDefinition<TSchema["fields"][TField]>;
declare const date: (value: Date | string) => string;

export { ElasticClient, type ElasticClientOptions, type ElasticFieldType, type ElasticModel, type ElasticSchema, type FieldDefinition, type InferDocument, type InferFieldValue, type InferModelDocument, type RefreshPolicy, type SchemaFields, type SearchHit, type SearchResult, type SortInput, type SortOrder, type WhereInput, createMappings, createModel, date, defineSchema, t };
