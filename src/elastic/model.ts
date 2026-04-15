import { ElasticClient } from "./client";
import { createMappings, type ElasticSchema } from "./schema";
import type {
  FieldDefinition,
  InferDocument,
  PrimitiveFromFieldDefinition,
  RefreshPolicy,
  SchemaFields,
  SearchResult,
  SortInput,
  StringFilter,
  WhereInput
} from "./types";

type WithId<T extends Record<string, unknown>> = T & { id: string };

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

const normalizeDateInput = (value: Date | string) =>
  value instanceof Date ? value.toISOString() : value;

const serializeDocument = <T extends Record<string, unknown>>(doc: T): Record<string, unknown> => {
  const output: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(doc)) {
    if (value instanceof Date) {
      output[key] = value.toISOString();
      continue;
    }
    output[key] = value;
  }
  return output;
};

const hydrateDocument = <TFields extends SchemaFields>(
  fields: TFields,
  source: Record<string, unknown>
): InferDocument<TFields> => {
  const output: Record<string, unknown> = {};
  for (const [fieldName, value] of Object.entries(source)) {
    const field = fields[fieldName];
    if (!field) {
      output[fieldName] = value;
      continue;
    }
    if (field.type === "date" && typeof value === "string") {
      output[fieldName] = new Date(value);
      continue;
    }
    output[fieldName] = value;
  }
  return output as InferDocument<TFields>;
};

const asArray = <T>(value: T | T[] | undefined): T[] => {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
};

const ensureObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isStringFilter = (value: unknown): value is StringFilter => ensureObject(value);

const escapeWildcard = (value: string) => value.replace(/[\\*?]/g, (m) => `\\${m}`);

const termFieldName = (fieldName: string, fieldDef?: FieldDefinition) =>
  fieldDef?.type === "text" ? `${fieldName}.keyword` : fieldName;

const buildFieldClauses = (
  fieldName: string,
  fieldValue: unknown,
  fieldDef?: FieldDefinition
): {
  positive: Array<Record<string, unknown>>;
  negative: Array<Record<string, unknown>>;
} => {
  const targetField = termFieldName(fieldName, fieldDef);
  const positive: Array<Record<string, unknown>> = [];
  const negative: Array<Record<string, unknown>> = [];

  if (!ensureObject(fieldValue) || fieldValue instanceof Date) {
    const value = fieldValue instanceof Date ? fieldValue.toISOString() : fieldValue;
    positive.push({ term: { [targetField]: value } });
    return { positive, negative };
  }

  if ("equals" in fieldValue) {
    const raw = fieldValue.equals as unknown;
    const value = raw instanceof Date ? raw.toISOString() : raw;
    positive.push({ term: { [targetField]: value } });
  }

  if ("contains" in fieldValue && typeof fieldValue.contains === "string") {
    positive.push({ wildcard: { [fieldName]: `*${escapeWildcard(fieldValue.contains)}*` } });
  }

  if ("startsWith" in fieldValue && typeof fieldValue.startsWith === "string") {
    positive.push({ wildcard: { [fieldName]: `${escapeWildcard(fieldValue.startsWith)}*` } });
  }

  if ("endsWith" in fieldValue && typeof fieldValue.endsWith === "string") {
    positive.push({ wildcard: { [fieldName]: `*${escapeWildcard(fieldValue.endsWith)}` } });
  }

  if ("in" in fieldValue && Array.isArray(fieldValue.in) && fieldValue.in.length > 0) {
    const values = fieldValue.in.map((item) => (item instanceof Date ? item.toISOString() : item));
    positive.push({ terms: { [targetField]: values } });
  }

  if ("notIn" in fieldValue && Array.isArray(fieldValue.notIn) && fieldValue.notIn.length > 0) {
    negative.push({ terms: { [targetField]: fieldValue.notIn } });
  }

  const range: Record<string, unknown> = {};
  if ("gt" in fieldValue && fieldValue.gt !== undefined) {
    range.gt = fieldValue.gt instanceof Date ? fieldValue.gt.toISOString() : fieldValue.gt;
  }
  if ("gte" in fieldValue && fieldValue.gte !== undefined) {
    range.gte = fieldValue.gte instanceof Date ? fieldValue.gte.toISOString() : fieldValue.gte;
  }
  if ("lt" in fieldValue && fieldValue.lt !== undefined) {
    range.lt = fieldValue.lt instanceof Date ? fieldValue.lt.toISOString() : fieldValue.lt;
  }
  if ("lte" in fieldValue && fieldValue.lte !== undefined) {
    range.lte = fieldValue.lte instanceof Date ? fieldValue.lte.toISOString() : fieldValue.lte;
  }
  if (Object.keys(range).length > 0) {
    positive.push({ range: { [fieldName]: range } });
  }

  return { positive, negative };
};

const buildWhereQuery = <TFields extends SchemaFields>(
  where: WhereInput<InferDocument<TFields>> | undefined,
  fields: TFields
): Record<string, unknown> => {
  if (!where || Object.keys(where).length === 0) {
    return { match_all: {} };
  }

  const must: Array<Record<string, unknown>> = [];
  const should: Array<Record<string, unknown>> = [];
  const mustNot: Array<Record<string, unknown>> = [];

  for (const [key, value] of Object.entries(where)) {
    if (value === undefined) continue;

    if (key === "AND" && Array.isArray(value)) {
      for (const item of value) {
        must.push(buildWhereQuery(item as WhereInput<InferDocument<TFields>>, fields));
      }
      continue;
    }

    if (key === "OR" && Array.isArray(value)) {
      for (const item of value) {
        should.push(buildWhereQuery(item as WhereInput<InferDocument<TFields>>, fields));
      }
      continue;
    }

    if (key === "NOT" && Array.isArray(value)) {
      for (const item of value) {
        mustNot.push(buildWhereQuery(item as WhereInput<InferDocument<TFields>>, fields));
      }
      continue;
    }

    if (key === "id") {
      if (typeof value === "string") {
        must.push({ ids: { values: [value] } });
      } else if (isStringFilter(value)) {
        if (value.equals) must.push({ ids: { values: [value.equals] } });
        if (value.in && value.in.length > 0) must.push({ ids: { values: value.in } });
        if (value.notIn && value.notIn.length > 0) mustNot.push({ ids: { values: value.notIn } });
      }
      continue;
    }

    const fieldDef = fields[key];
    const { positive, negative } = buildFieldClauses(key, value, fieldDef);
    must.push(...positive);
    mustNot.push(...negative);
  }

  const boolQuery: Record<string, unknown> = {};
  if (must.length > 0) boolQuery.must = must;
  if (mustNot.length > 0) boolQuery.must_not = mustNot;
  if (should.length > 0) {
    boolQuery.should = should;
    boolQuery.minimum_should_match = 1;
  }

  if (Object.keys(boolQuery).length === 0) {
    return { match_all: {} };
  }

  return { bool: boolQuery };
};

const buildSort = <T extends Record<string, unknown>>(
  orderBy: SortInput<T> | Array<SortInput<T>> | undefined
): Array<Record<string, unknown>> | undefined => {
  if (!orderBy) return undefined;

  const sortEntries = asArray(orderBy).flatMap((sortItem) =>
    Object.entries(sortItem).map(([field, order]) => ({ [field]: { order } }))
  );

  return sortEntries.length > 0 ? sortEntries : undefined;
};

const getTotalHits = (total: number | { value: number; relation: string }) =>
  typeof total === "number" ? total : total.value;

export interface ElasticModel<TDoc extends Record<string, unknown>> {
  createIndex(options?: { ifNotExists?: boolean; recreate?: boolean }): Promise<void>;
  create(args: { data: TDoc; id?: string; refresh?: RefreshPolicy }): Promise<WithId<TDoc>>;
  index(args: { data: TDoc; id?: string; refresh?: RefreshPolicy }): Promise<WithId<TDoc>>;
  update(args: { where: { id: string }; data: Partial<TDoc>; refresh?: RefreshPolicy }): Promise<WithId<TDoc>>;
  delete(args: { where: { id: string }; refresh?: RefreshPolicy }): Promise<{ id: string }>;
  findUnique(args: { where: { id: string } }): Promise<WithId<TDoc> | null>;
  findMany(args?: FindManyArgs<TDoc>): Promise<Array<WithId<TDoc>>>;
  search(args: RawSearchArgs): Promise<SearchResult<TDoc>>;
}

export const createModel = <TFields extends SchemaFields>(
  client: ElasticClient,
  schema: ElasticSchema<TFields>
): ElasticModel<InferDocument<TFields>> => {
  type Doc = InferDocument<TFields>;

  return {
    async createIndex(options?: { ifNotExists?: boolean; recreate?: boolean }) {
      const ifNotExists = options?.ifNotExists ?? true;
      const recreate = options?.recreate ?? false;

      const exists = await client.indexExists(schema.index);
      if (exists && recreate) {
        await client.deleteIndex(schema.index);
      }
      if (exists && ifNotExists && !recreate) {
        return;
      }

      const mappingPayload = createMappings(schema);
      const createIndexBody: { settings?: Record<string, unknown>; mappings?: Record<string, unknown> } = {
        mappings: mappingPayload.mappings
      };
      if (schema.settings) {
        createIndexBody.settings = schema.settings;
      }
      await client.createIndex(schema.index, createIndexBody);
    },

    async create(args) {
      const payload = serializeDocument(args.data as Record<string, unknown>);
      const indexOptions: { id?: string; refresh?: RefreshPolicy } = {
        refresh: args.refresh ?? "wait_for"
      };
      if (args.id) {
        indexOptions.id = args.id;
      }
      const response = await client.indexDocument(schema.index, payload, indexOptions);
      const id = ((response as { _id?: string })._id ?? args.id) as string;
      return {
        ...(args.data as Doc),
        id
      };
    },

    async index(args) {
      return this.create(args);
    },

    async update(args) {
      const partial = serializeDocument(args.data as Record<string, unknown>);
      await client.updateDocument(schema.index, args.where.id, partial as Partial<Record<string, unknown>>, args.refresh);
      const updated = await this.findUnique({ where: { id: args.where.id } });
      if (!updated) {
        throw new Error(`Document not found after update: ${args.where.id}`);
      }
      return updated;
    },

    async delete(args) {
      await client.deleteDocument(schema.index, args.where.id, args.refresh);
      return { id: args.where.id };
    },

    async findUnique(args) {
      const result = await client.getDocument<Record<string, unknown>>(schema.index, args.where.id);
      if (!result.found || !result._source) {
        return null;
      }
      const hydrated = hydrateDocument(schema.fields, result._source);
      return {
        ...hydrated,
        id: result._id
      };
    },

    async findMany(args) {
      const query = buildWhereQuery(args?.where, schema.fields);
      const body: Record<string, unknown> = {
        query
      };

      if (typeof args?.take === "number") body.size = args.take;
      if (typeof args?.skip === "number") body.from = args.skip;

      const sort = buildSort(args?.orderBy);
      if (sort) body.sort = sort;

      const response = await client.search<Record<string, unknown>>(schema.index, body);
      return response.hits.hits.map((hit) => ({
        ...hydrateDocument(schema.fields, hit._source),
        id: hit._id
      }));
    },

    async search(args) {
      const body: Record<string, unknown> = {
        query: args.query
      };

      if (typeof args.take === "number") body.size = args.take;
      if (typeof args.skip === "number") body.from = args.skip;
      if (args.sort) body.sort = args.sort;

      const response = await client.search<Record<string, unknown>>(schema.index, body);
      return {
        took: response.took,
        total: getTotalHits(response.hits.total),
        hits: response.hits.hits.map((hit) => ({
          id: hit._id,
          score: hit._score,
          source: hydrateDocument(schema.fields, hit._source)
        }))
      };
    }
  };
};

export type InferModelDocument<TSchema extends ElasticSchema<SchemaFields>> = InferDocument<TSchema["fields"]>;

export type InferFieldValue<TSchema extends ElasticSchema<SchemaFields>, TField extends keyof TSchema["fields"]> =
  PrimitiveFromFieldDefinition<TSchema["fields"][TField]>;

export const date = normalizeDateInput;
