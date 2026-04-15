import type { ElasticFieldType, FieldDefinition, SchemaFields } from "./types";

export interface ElasticSchema<TFields extends SchemaFields> {
  index: string;
  fields: TFields;
  settings?: Record<string, unknown>;
}

type FieldOption = {
  optional?: boolean;
  analyzer?: string;
  index?: boolean;
};

const defineField =
  <T extends ElasticFieldType>(type: T) =>
  (options: FieldOption = {}): FieldDefinition<T> => ({
    type,
    ...options
  });

export const t = {
  keyword: defineField("keyword"),
  text: defineField("text"),
  integer: defineField("integer"),
  float: defineField("float"),
  boolean: defineField("boolean"),
  date: defineField("date")
};

export const defineSchema = <TFields extends SchemaFields>(schema: ElasticSchema<TFields>) => schema;

export const createMappings = <TFields extends SchemaFields>(schema: ElasticSchema<TFields>) => {
  const properties = Object.entries(schema.fields).reduce<Record<string, Record<string, unknown>>>(
    (acc, [fieldName, fieldDef]) => {
      const mapping: Record<string, unknown> = { type: fieldDef.type };
      if (fieldDef.analyzer) mapping.analyzer = fieldDef.analyzer;
      if (typeof fieldDef.index === "boolean") mapping.index = fieldDef.index;
      acc[fieldName] = mapping;
      return acc;
    },
    {}
  );

  return {
    mappings: {
      properties
    }
  };
};
