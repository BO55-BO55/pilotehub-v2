#!/usr/bin/env node
// Generates src/lib/supabase/database.types.ts from a database that has the migrations
// applied, in the same shape as `supabase gen types typescript` (Tables, Views, Functions,
// Enums with Row/Insert/Update/Relationships). Used because the Supabase CLI generator
// needs Docker images; output is equivalent for supabase-js typing purposes.
//
// Usage: node scripts/gen-db-types.mjs <postgres-connection-string>  (normally via `npm run db:types`)
import pg from "pg";

const conn = process.argv[2];
if (!conn) {
  console.error("usage: gen-db-types.mjs <connection string>");
  process.exit(1);
}
const client = new pg.Client({ connectionString: conn });
await client.connect();
const q = async (sql, params) => (await client.query(sql, params)).rows;

const SCHEMA = "public";

const enums = await q(
  `select t.typname as name, array_agg(e.enumlabel::text order by e.enumsortorder) as labels
   from pg_type t join pg_enum e on e.enumtypid = t.oid join pg_namespace n on n.oid = t.typnamespace
   where n.nspname = $1 group by t.typname order by t.typname`,
  [SCHEMA],
);
const enumNames = new Set(enums.map((e) => e.name));

function tsType(udt, isArray) {
  const base = (() => {
    if (enumNames.has(udt)) return `Database["public"]["Enums"]["${udt}"]`;
    switch (udt) {
      case "uuid": case "text": case "varchar": case "bpchar": case "citext": case "name":
      case "timestamptz": case "timestamp": case "date": case "time": case "timetz": case "interval":
      case "bytea": case "inet": case "regconfig": case "regdictionary":
        return "string";
      case "int2": case "int4": case "int8": case "float4": case "float8": case "numeric": case "oid":
        return "number";
      case "bool":
        return "boolean";
      case "json": case "jsonb":
        return "Json";
      case "void":
        return "undefined";
      default:
        return "unknown";
    }
  })();
  return isArray ? `${base}[]` : base;
}

const columns = await q(
  `select c.table_name, c.column_name, c.is_nullable = 'YES' as nullable,
          c.column_default is not null as has_default, c.is_identity = 'YES' as is_identity,
          c.identity_generation, c.is_generated = 'ALWAYS' as is_generated,
          c.data_type = 'ARRAY' as is_array,
          case when c.data_type = 'ARRAY' then ltrim(c.udt_name, '_') else c.udt_name end as udt,
          t.table_type
   from information_schema.columns c
   join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name
   where c.table_schema = $1
   order by c.table_name, c.ordinal_position`,
  [SCHEMA],
);

const fks = await q(
  `select con.conname as name, cl.relname as table_name, ref.relname as referenced,
          (select array_agg(a.attname::text order by k.ord) from unnest(con.conkey) with ordinality k(attnum, ord)
             join pg_attribute a on a.attrelid = con.conrelid and a.attnum = k.attnum) as columns,
          (select array_agg(a.attname::text order by k.ord) from unnest(con.confkey) with ordinality k(attnum, ord)
             join pg_attribute a on a.attrelid = con.confrelid and a.attnum = k.attnum) as referenced_columns,
          exists (select 1 from pg_index i where i.indrelid = con.conrelid and i.indisunique
                    and i.indkey::int2[] @> con.conkey and array_length(i.indkey::int2[], 1) = array_length(con.conkey, 1)) as one_to_one
   from pg_constraint con
   join pg_class cl on cl.oid = con.conrelid
   join pg_class ref on ref.oid = con.confrelid
   join pg_namespace n on n.oid = cl.relnamespace
   join pg_namespace rn on rn.oid = ref.relnamespace
   where con.contype = 'f' and n.nspname = $1 and rn.nspname = $1
   order by cl.relname, con.conname`,
  [SCHEMA],
);

const functions = await q(
  `select p.proname as name, p.proretset as returns_set,
          pg_catalog.format_type(p.prorettype, null) as return_type,
          coalesce(p.proargnames::text[], '{}') as arg_names,
          coalesce((select array_agg(format_type(t, null) order by o) from unnest(p.proargtypes::oid[]) with ordinality as x(t, o)), '{}') as arg_types,
          p.pronargdefaults as n_defaults, p.pronargs as n_args
   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = $1 and p.prokind = 'f'
   order by p.proname`,
  [SCHEMA],
);

function fmtTypeToTs(formatted) {
  const isArray = formatted.endsWith("[]");
  let base = isArray ? formatted.slice(0, -2) : formatted;
  base = base.replace(/^public\./, "");
  const map = {
    uuid: "uuid", text: "text", smallint: "int2", integer: "int4", bigint: "int8", boolean: "bool",
    jsonb: "jsonb", json: "json", void: "void", numeric: "numeric",
    "timestamp with time zone": "timestamptz", "character varying": "varchar",
  };
  return tsType(map[base] ?? base, isArray);
}

const tables = new Map();
for (const c of columns) {
  if (!tables.has(c.table_name)) tables.set(c.table_name, { type: c.table_type, cols: [] });
  tables.get(c.table_name).cols.push(c);
}

const lines = [];
const ind = (n) => "  ".repeat(n);
lines.push("// Generated by scripts/gen-db-types.mjs from supabase/migrations. Do not edit by hand.");
lines.push("export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];");
lines.push("");
lines.push("export type Database = {");
lines.push(`${ind(1)}__InternalSupabase: { PostgrestVersion: "12" };`);
lines.push(`${ind(1)}public: {`);

for (const [section, kind] of [["Tables", "BASE TABLE"], ["Views", "VIEW"]]) {
  lines.push(`${ind(2)}${section}: {`);
  for (const [name, t] of tables) {
    if (t.type !== kind) continue;
    lines.push(`${ind(3)}${name}: {`);
    lines.push(`${ind(4)}Row: {`);
    for (const c of t.cols) lines.push(`${ind(5)}${c.column_name}: ${tsType(c.udt, c.is_array)}${c.nullable ? " | null" : ""};`);
    lines.push(`${ind(4)}};`);
    if (kind === "BASE TABLE") {
      lines.push(`${ind(4)}Insert: {`);
      for (const c of t.cols) {
        if (c.is_generated || c.identity_generation === "ALWAYS") {
          lines.push(`${ind(5)}${c.column_name}?: never;`);
          continue;
        }
        const optional = c.nullable || c.has_default || c.is_identity;
        lines.push(`${ind(5)}${c.column_name}${optional ? "?" : ""}: ${tsType(c.udt, c.is_array)}${c.nullable ? " | null" : ""};`);
      }
      lines.push(`${ind(4)}};`);
      lines.push(`${ind(4)}Update: {`);
      for (const c of t.cols) {
        if (c.is_generated || c.identity_generation === "ALWAYS") {
          lines.push(`${ind(5)}${c.column_name}?: never;`);
          continue;
        }
        lines.push(`${ind(5)}${c.column_name}?: ${tsType(c.udt, c.is_array)}${c.nullable ? " | null" : ""};`);
      }
      lines.push(`${ind(4)}};`);
    }
    const rels = fks.filter((f) => f.table_name === name);
    lines.push(`${ind(4)}Relationships: [`);
    for (const r of rels) {
      lines.push(
        `${ind(5)}{ foreignKeyName: "${r.name}"; columns: ${JSON.stringify(r.columns)}; isOneToOne: ${r.one_to_one}; referencedRelation: "${r.referenced}"; referencedColumns: ${JSON.stringify(r.referenced_columns)} },`,
      );
    }
    lines.push(`${ind(4)}];`);
    lines.push(`${ind(3)}};`);
  }
  lines.push(`${ind(2)}};`);
}

lines.push(`${ind(2)}Functions: {`);
for (const f of functions) {
  const n = f.n_args;
  const names = f.arg_names.slice(0, n);
  const types = f.arg_types;
  lines.push(`${ind(3)}${f.name}: {`);
  if (n === 0) {
    lines.push(`${ind(4)}Args: never;`);
  } else {
    lines.push(`${ind(4)}Args: {`);
    names.forEach((argName, i) => {
      const optional = i >= n - f.n_defaults;
      lines.push(`${ind(5)}${argName}${optional ? "?" : ""}: ${fmtTypeToTs(types[i])};`);
    });
    lines.push(`${ind(4)}};`);
  }
  const ret = fmtTypeToTs(f.return_type);
  lines.push(`${ind(4)}Returns: ${f.returns_set ? `${ret}[]` : ret};`);
  lines.push(`${ind(3)}};`);
}
lines.push(`${ind(2)}};`);

lines.push(`${ind(2)}Enums: {`);
for (const e of enums) lines.push(`${ind(3)}${e.name}: ${e.labels.map((l) => JSON.stringify(l)).join(" | ")};`);
lines.push(`${ind(2)}};`);
lines.push(`${ind(2)}CompositeTypes: { [_ in never]: never };`);
lines.push(`${ind(1)}};`);
lines.push("};");
lines.push("");
lines.push('type PublicSchema = Database["public"];');
lines.push('export type Tables<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Row"];');
lines.push('export type Enums<T extends keyof PublicSchema["Enums"]> = PublicSchema["Enums"][T];');
lines.push("");

process.stdout.write(lines.join("\n"));
await client.end();
