export enum DataType {
  Int,
  Float,
  Text,
  Bool,
}

export type Value = number | string | boolean;

export interface Column {
  name: string;
  type: DataType;
}

export interface Schema {
  tableName: string;
  columns: Column[];
  firstPage: number;
}

export interface Row {
  values: Value[];
}

export interface QueryResult {
  type: 'create' | 'insert' | 'select' | 'delete' | 'update';
  columns?: string[];
  rows?: Row[];
  affected?: number;
  message?: string;
}

export interface Condition {
  column: string;
  op: '=' | '!=' | '<' | '>' | '<=' | '>=';
  value: Value;
}

export interface WhereClause {
  conditions: Condition[];
}

export interface Assignment {
  column: string;
  value: Value;
}

export interface CreateTableStmt {
  type: 'create_table';
  tableName: string;
  columns: Column[];
}

export interface InsertStmt {
  type: 'insert';
  tableName: string;
  values: Value[];
}

export interface SelectStmt {
  type: 'select';
  columns: string[];
  tableName: string;
  where: WhereClause | null;
}

export interface DeleteStmt {
  type: 'delete';
  tableName: string;
  where: WhereClause | null;
}

export interface UpdateStmt {
  type: 'update';
  tableName: string;
  assignments: Assignment[];
  where: WhereClause | null;
}

export type Statement = CreateTableStmt | InsertStmt | SelectStmt | DeleteStmt | UpdateStmt;
