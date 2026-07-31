import * as fs from 'node:fs';
import { Page, PAGE_SIZE, PAGE_TYPE_HEADER, PAGE_TYPE_DATA } from './page.js';

export class Pager {
  private fd: number = -1;
  private cache: Map<number, Page> = new Map();
  private dirty: Set<number> = new Set();
  private _numPages: number = 0;

  get numPages(): number {
    return this._numPages;
  }

  open(path: string): void {
    let exists = true;
    try {
      fs.accessSync(path, fs.constants.R_OK);
    } catch {
      exists = false;
    }

    this.fd = fs.openSync(path, exists ? 'r+' : 'w+');

    if (exists) {
      const stat = fs.fstatSync(this.fd);
      this._numPages = Math.floor(stat.size / PAGE_SIZE);
      if (stat.size > 0 && stat.size % PAGE_SIZE !== 0) {
        fs.ftruncateSync(this.fd, this._numPages * PAGE_SIZE);
      }
    } else {
      this._numPages = 0;
    }

    if (this._numPages === 0) {
      const p = new Page(0);
      p.type = PAGE_TYPE_HEADER;
      p.freeOffset = 9;
      p.recordCount = 0;
      p.nextPage = 0;
      this.cache.set(0, p);
      this.dirty.add(0);
      this._numPages = 1;
      this.flushPage(0);
    }
  }

  close(): void {
    this.flush();
    fs.closeSync(this.fd);
  }

  getPage(num: number): Page {
    if (this.cache.has(num)) {
      return this.cache.get(num)!;
    }
    const raw = Buffer.alloc(PAGE_SIZE);
    const read = fs.readSync(this.fd, raw, 0, PAGE_SIZE, num * PAGE_SIZE);
    if (read !== PAGE_SIZE) {
      raw.fill(0);
    }
    const page = new Page(num, new Uint8Array(raw));
    this.cache.set(num, page);
    return page;
  }

  markDirty(num: number): void {
    this.dirty.add(num);
  }

  allocatePage(): number {
    const num = this._numPages;
    const p = new Page(num);
    p.type = PAGE_TYPE_DATA;
    p.freeOffset = 9;
    p.recordCount = 0;
    p.nextPage = 0;
    this.cache.set(num, p);
    this.dirty.add(num);
    this._numPages++;
    return num;
  }

  private flushPage(num: number): void {
    const p = this.cache.get(num);
    if (!p) return;
    const buf = Buffer.from(p.data);
    fs.writeSync(this.fd, buf, 0, PAGE_SIZE, num * PAGE_SIZE);
  }

  flush(): void {
    for (const num of this.dirty) {
      this.flushPage(num);
    }
    this.dirty.clear();
    fs.fsyncSync(this.fd);
  }
}
