import { Pager } from './storage/pager.js';
import { HEADER_SIZE, PAGE_SIZE, PAGE_TYPE_DATA } from './storage/page.js';
import { serializeRow, deserializeRow } from './storage/row-format.js';
import { Lexer } from './sql/lexer.js';
import { Parser } from './sql/parser.js';
import { Executor } from './executor/executor.js';
import { Schema, DataType, Column, Value, Row, Statement, QueryResult } from './types.js';

export class Database {
  private pager!: Pager;
  private schemas: Map<string, Schema> = new Map();

  open(path: string): void {
    this.pager = new Pager();
    this.pager.open(path);
    this.loadSchemas();
  }

  close(): void {
    this.saveSchemas();
    this.pager.close();
  }

  execute(sql: string): QueryResult {
    const lexer = new Lexer(sql);
    const tokens = lexer.tokenize();
    const parser = new Parser(tokens);
    const stmt = parser.parse();
    const executor = new Executor(this, stmt);
    return executor.execute();
  }

  getSchema(tableName: string): Schema | undefined {
    return this.schemas.get(tableName.toLowerCase());
  }

  getPager(): Pager {
    return this.pager;
  }

  createTable(schema: Schema): void {
    this.schemas.set(schema.tableName.toLowerCase(), schema);
    this.saveSchemas();
  }

  insertRow(tableName: string, values: Value[]): void {
    const schema = this.schemas.get(tableName.toLowerCase());
    if (!schema) throw new Error(`Table '${tableName}' not found`);

    const rowBytes = serializeRow(schema, values);
    const pageNum = this.findOrAllocPage(schema, rowBytes.length);
    const page = this.pager.getPage(pageNum);

    page.data.set(rowBytes, page.freeOffset);
    page.freeOffset += rowBytes.length;
    page.recordCount++;
    this.pager.markDirty(pageNum);
  }

  private findOrAllocPage(schema: Schema, needed: number): number {
    let pageNum = schema.firstPage;
    let last = 0;

    while (pageNum !== 0) {
      const p = this.pager.getPage(pageNum);
      if (PAGE_SIZE - p.freeOffset >= needed) return pageNum;
      last = pageNum;
      pageNum = p.nextPage;
    }

    const newPage = this.pager.allocatePage();
    if (schema.firstPage === 0) {
      schema.firstPage = newPage;
      this.saveSchemas();
    } else {
      const lastPage = this.pager.getPage(last);
      lastPage.nextPage = newPage;
      this.pager.markDirty(last);
    }
    return newPage;
  }

  private loadSchemas(): void {
    const hp = this.pager.getPage(0);
    const d = hp.data;
    let off = HEADER_SIZE;
    if (off >= PAGE_SIZE) return;

    const count = d[off] | (d[off + 1] << 8);
    off += 2;

    for (let t = 0; t < count; t++) {
      const nameLen = d[off++];
      const tableName = new TextDecoder().decode(d.subarray(off, off + nameLen));
      off += nameLen;

      const firstPage = d[off] | (d[off + 1] << 8) | (d[off + 2] << 16) | (d[off + 3] << 24);
      off += 4;

      const colCount = d[off++];
      const columns: Column[] = [];
      for (let c = 0; c < colCount; c++) {
        const colLen = d[off++];
        const colName = new TextDecoder().decode(d.subarray(off, off + colLen));
        off += colLen;
        const colType = d[off++] as DataType;
        columns.push({ name: colName, type: colType });
      }

      this.schemas.set(tableName.toLowerCase(), { tableName, columns, firstPage });
    }
  }

  private saveSchemas(): void {
    const hp = this.pager.getPage(0);
    const d = hp.data;
    let off = HEADER_SIZE;

    const encoder = new TextEncoder();
    const names = Array.from(this.schemas.keys());

    d[off] = names.length & 0xff;
    d[off + 1] = (names.length >> 8) & 0xff;
    off += 2;

    for (const key of names) {
      const s = this.schemas.get(key)!;
      const nameBytes = encoder.encode(s.tableName);

      d[off++] = nameBytes.length;
      d.set(nameBytes, off);
      off += nameBytes.length;

      d[off]      = s.firstPage & 0xff;
      d[off + 1]  = (s.firstPage >> 8) & 0xff;
      d[off + 2]  = (s.firstPage >> 16) & 0xff;
      d[off + 3]  = (s.firstPage >> 24) & 0xff;
      off += 4;

      d[off++] = s.columns.length;

      for (const col of s.columns) {
        const colBytes = encoder.encode(col.name);
        d[off++] = colBytes.length;
        d.set(colBytes, off);
        off += colBytes.length;
        d[off++] = col.type;
      }
    }

    hp.freeOffset = off;
    hp.recordCount = names.length;
    this.pager.markDirty(0);
  }
}
