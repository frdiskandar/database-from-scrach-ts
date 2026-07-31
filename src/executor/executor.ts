import { Database } from '../database.js';
import {
  Statement, CreateTableStmt, InsertStmt, SelectStmt, DeleteStmt, UpdateStmt,
  Schema, Row, QueryResult, WhereClause, Value, DataType,
} from '../types.js';
import { serializeRow, deserializeRow } from '../storage/row-format.js';
import { PAGE_SIZE, HEADER_SIZE, PAGE_TYPE_DATA } from '../storage/page.js';

export class Executor {
  constructor(private db: Database, private stmt: Statement) {}

  execute(): QueryResult {
    switch (this.stmt.type) {
      case 'create_table': return this.createTable(this.stmt);
      case 'insert':       return this.insert(this.stmt);
      case 'select':       return this.select(this.stmt);
      case 'delete':       return this.delete(this.stmt);
      case 'update':       return this.update(this.stmt);
    }
  }

  private createTable(stmt: CreateTableStmt): QueryResult {
    this.db.createTable({ tableName: stmt.tableName, columns: stmt.columns, firstPage: 0 });
    return { type: 'create', message: `Table '${stmt.tableName}' created` };
  }

  private insert(stmt: InsertStmt): QueryResult {
    const schema = this.db.getSchema(stmt.tableName);
    if (!schema) throw new Error(`Table '${stmt.tableName}' not found`);

    const values = stmt.values.map((v, i) => this.castValue(v, schema.columns[i].type));
    this.db.insertRow(stmt.tableName, values);
    return { type: 'insert', affected: 1 };
  }

  private select(stmt: SelectStmt): QueryResult {
    const schema = this.db.getSchema(stmt.tableName);
    if (!schema) throw new Error(`Table '${stmt.tableName}' not found`);

    const rows: Row[] = [];
    let pageNum = schema.firstPage;

    while (pageNum !== 0) {
      const page = this.db.getPager().getPage(pageNum);
      if (page.type !== PAGE_TYPE_DATA) { pageNum = page.nextPage; continue; }

      let offset = HEADER_SIZE;
      const totalRows = page.recordCount;
      for (let i = 0; i < totalRows; i++) {
        const { values, deleted, rowLength } = deserializeRow(schema, page.data, offset);
        if (!deleted) {
          if (stmt.where && !this.evalWhere(stmt.where, schema, values)) {
            offset += rowLength;
            continue;
          }
          if (stmt.columns.length === 1 && stmt.columns[0] === '*') {
            rows.push({ values: [...values] });
          } else {
            const projected: Value[] = [];
            for (const col of stmt.columns) {
              const idx = schema.columns.findIndex(c => c.name.toLowerCase() === col.toLowerCase());
              if (idx === -1) throw new Error(`Column '${col}' not found`);
              projected.push(values[idx]);
            }
            rows.push({ values: projected });
          }
        }
        offset += rowLength;
      }
      pageNum = page.nextPage;
    }

    const columns = stmt.columns.length === 1 && stmt.columns[0] === '*'
      ? schema.columns.map(c => c.name)
      : stmt.columns;

    return { type: 'select', columns, rows };
  }

  private delete(stmt: DeleteStmt): QueryResult {
    const schema = this.db.getSchema(stmt.tableName);
    if (!schema) throw new Error(`Table '${stmt.tableName}' not found`);

    let affected = 0;
    let pageNum = schema.firstPage;
    const pager = this.db.getPager();

    while (pageNum !== 0) {
      const page = pager.getPage(pageNum);
      if (page.type !== PAGE_TYPE_DATA) { pageNum = page.nextPage; continue; }

      let offset = HEADER_SIZE;
      const total = page.recordCount;
      for (let i = 0; i < total; i++) {
        const { values, deleted, rowLength } = deserializeRow(schema, page.data, offset);
        if (!deleted) {
          if (!stmt.where || this.evalWhere(stmt.where, schema, values)) {
            page.data[offset] = 1;
            pager.markDirty(pageNum);
            affected++;
          }
        }
        offset += rowLength;
      }
      pageNum = page.nextPage;
    }

    return { type: 'delete', affected };
  }

  private update(stmt: UpdateStmt): QueryResult {
    const schema = this.db.getSchema(stmt.tableName);
    if (!schema) throw new Error(`Table '${stmt.tableName}' not found`);

    let affected = 0;
    let pageNum = schema.firstPage;
    const pager = this.db.getPager();

    while (pageNum !== 0) {
      const page = pager.getPage(pageNum);
      if (page.type !== PAGE_TYPE_DATA) { pageNum = page.nextPage; continue; }

      let offset = HEADER_SIZE;
      const total = page.recordCount;
      for (let i = 0; i < total; i++) {
        const { values, deleted, rowLength } = deserializeRow(schema, page.data, offset);

        if (!deleted) {
          if (!stmt.where || this.evalWhere(stmt.where, schema, values)) {
            page.data[offset] = 1;

            const newValues = [...values];
            for (const a of stmt.assignments) {
              const idx = schema.columns.findIndex(c => c.name.toLowerCase() === a.column.toLowerCase());
              if (idx === -1) throw new Error(`Column '${a.column}' not found`);
              newValues[idx] = this.castValue(a.value, schema.columns[idx].type);
            }

            const rowBytes = serializeRow(schema, newValues);
            if (PAGE_SIZE - page.freeOffset >= rowBytes.length) {
              page.data.set(rowBytes, page.freeOffset);
              page.freeOffset += rowBytes.length;
              page.recordCount++;
              pager.markDirty(pageNum);
            } else {
              this.db.insertRow(stmt.tableName, newValues);
            }
            affected++;
          }
        }
        offset += rowLength;
      }
      pageNum = page.nextPage;
    }

    return { type: 'update', affected };
  }

  private castValue(value: Value, type: DataType): Value {
    switch (type) {
      case DataType.Int:   return Number(value) | 0;
      case DataType.Float: return Number(value);
      case DataType.Text:  return String(value);
      case DataType.Bool:  return value === true || value === 1 || value === '1' || String(value).toLowerCase() === 'true';
    }
  }

  private evalWhere(where: WhereClause, schema: Schema, values: Value[]): boolean {
    for (const c of where.conditions) {
      const idx = schema.columns.findIndex(col => col.name.toLowerCase() === c.column.toLowerCase());
      if (idx === -1) throw new Error(`Column '${c.column}' not found`);

      const actual = values[idx];
      const expected = this.castValue(c.value, schema.columns[idx].type);

      let ok: boolean;
      switch (c.op) {
        case '=':  ok = actual === expected; break;
        case '!=': ok = actual !== expected; break;
        case '<':  ok = (actual as number) <  (expected as number); break;
        case '>':  ok = (actual as number) >  (expected as number); break;
        case '<=': ok = (actual as number) <= (expected as number); break;
        case '>=': ok = (actual as number) >= (expected as number); break;
      }
      if (!ok) return false;
    }
    return true;
  }
}
