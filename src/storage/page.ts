export const PAGE_SIZE = 4096;

export const PAGE_TYPE_HEADER = 0;
export const PAGE_TYPE_DATA = 1;

export const OFF_TYPE = 0;
export const OFF_FREE = 1;
export const OFF_RECORDS = 3;
export const OFF_NEXT = 5;
export const HEADER_SIZE = 9;

export class Page {
  data: Uint8Array;

  constructor(public num: number, data?: Uint8Array) {
    this.data = data ?? new Uint8Array(PAGE_SIZE);
  }

  get type(): number {
    return this.data[OFF_TYPE];
  }
  set type(v: number) {
    this.data[OFF_TYPE] = v;
  }

  get freeOffset(): number {
    return this.data[OFF_FREE] | (this.data[OFF_FREE + 1] << 8);
  }
  set freeOffset(v: number) {
    this.data[OFF_FREE] = v & 0xff;
    this.data[OFF_FREE + 1] = (v >> 8) & 0xff;
  }

  get recordCount(): number {
    return this.data[OFF_RECORDS] | (this.data[OFF_RECORDS + 1] << 8);
  }
  set recordCount(v: number) {
    this.data[OFF_RECORDS] = v & 0xff;
    this.data[OFF_RECORDS + 1] = (v >> 8) & 0xff;
  }

  get nextPage(): number {
    return (
      this.data[OFF_NEXT] |
      (this.data[OFF_NEXT + 1] << 8) |
      (this.data[OFF_NEXT + 2] << 16) |
      (this.data[OFF_NEXT + 3] << 24)
    );
  }
  set nextPage(v: number) {
    this.data[OFF_NEXT] = v & 0xff;
    this.data[OFF_NEXT + 1] = (v >> 8) & 0xff;
    this.data[OFF_NEXT + 2] = (v >> 16) & 0xff;
    this.data[OFF_NEXT + 3] = (v >> 24) & 0xff;
  }
}
