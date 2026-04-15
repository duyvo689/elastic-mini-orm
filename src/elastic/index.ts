export { ElasticClient, type ElasticClientOptions } from "./client";
export { createModel, date, type ElasticModel, type InferFieldValue, type InferModelDocument } from "./model";
export { defineSchema, createMappings, t, type ElasticSchema } from "./schema";
export type {
  ElasticFieldType,
  FieldDefinition,
  InferDocument,
  RefreshPolicy,
  SchemaFields,
  SearchHit,
  SearchResult,
  SortInput,
  SortOrder,
  WhereInput
} from "./types";
