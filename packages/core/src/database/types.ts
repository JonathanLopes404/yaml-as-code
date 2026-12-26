/** What the database holds, independent of the library that talks to it. */

export type ColumnDefault =
  | { kind: 'value'; value: string | number | boolean }
  | { kind: 'now' }
  | { kind: 'uuid' }

export interface Column {
  name: string
  /** `serial`, `varchar(255)`, `timestamptz` or `<schema>.<enum>`. */
  sqlType: string
  /** `sqlType` is an enum of the project. */
  enum?: boolean
  nullable: boolean
  /** The only column of the primary key. */
  primaryKey?: boolean
  default?: ColumnDefault
  /** It comes from the parent table, which also changes it. */
  inherited?: boolean
}

/** The table another one inherits from. */
export interface Parent {
  schema: string
  table: string
}

export interface ForeignKey {
  name: string
  column: string
  targetSchema: string
  targetTable: string
  targetColumn: string
  cascade: boolean
}

export interface UniqueConstraint {
  name: string
  columns: string[]
}

export interface Table {
  schema: string
  name: string
  columns: Column[]
  /** The columns of a composite primary key: a join table. */
  compositeKey?: string[]
  foreignKeys: ForeignKey[]
  unique: UniqueConstraint[]
  inherits?: Parent
}

export interface EnumType {
  schema: string
  name: string
  values: string[]
}

export interface Snapshot {
  schemas: string[]
  enums: EnumType[]
  /** Keyed by who declares it, so a renamed table is not a new one. */
  tables: Record<string, Table>
}

/** One step of a migration. */
export type Operation =
  | { operation: 'createSchema' | 'dropSchema'; schema: string }
  | {
      operation: 'createEnum' | 'dropEnum'
      schema: string
      name: string
      values: string[]
    }
  | {
      operation: 'addEnumValue'
      schema: string
      name: string
      value: string
    }
  | {
      operation: 'createTable'
      schema: string
      table: string
      /** Without those of the parent. */
      columns: Column[]
      /** A primary key over columns declared elsewhere, or over several. */
      compositeKey?: string[]
      inherits?: Parent
    }
  | { operation: 'dropTable'; schema: string; table: string }
  | {
      operation: 'addColumn'
      schema: string
      table: string
      column: Column
    }
  | {
      operation: 'dropColumn'
      schema: string
      table: string
      name: string
    }
  | {
      operation: 'setDefault'
      schema: string
      table: string
      column: string
      /** Absent: the default is removed. */
      default?: ColumnDefault
    }
  | ({ operation: 'addForeignKey'; schema: string; table: string } & ForeignKey)
  | ({
      operation: 'addUnique'
      schema: string
      table: string
    } & UniqueConstraint)
  | {
      operation: 'dropConstraint'
      schema: string
      table: string
      name: string
    }
  | { operation: 'irreversible'; reason: string }

/** One migration file: what it does and how to undo it. */
export interface Migration {
  /** `create_table_users_users`. */
  name: string
  up: Operation[]
  down: Operation[]
}

export interface Difference {
  /** In the order they run. */
  migrations: Migration[]
  /** Changes yac does not write a migration for. */
  refused: string[]
  /** Changes that lose data. */
  destructive: string[]
}

/** A step and the one that undoes it. */
export interface Change {
  up: Operation
  down: Operation
}

/** The changes of one migration file, while it is being put together. */
export interface Unit {
  name: string
  kind: UnitKind
  /** `<schema>.<table>`, for the units of a table. */
  table?: string
  changes: Change[]
}

export type UnitKind =
  | 'schema'
  | 'createType'
  | 'addValues'
  | 'createTable'
  | 'updateTable'
  | 'foreignKeys'
  | 'dropForeignKeys'
  | 'dropTable'
  | 'dropType'
