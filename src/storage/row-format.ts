import { DataType, Value, Schema, Row } from '../types.js';

export function serializeRow(schema: Schema, values: Value[]): Uint8Array {
  let size = 1;
  for (let i = 0; i < schema.columns.length; i++) {
    const col = schema.columns[i];
    switch (col.type) {
      case DataType.Int:    size += 4; break;
      case DataType.Float:  size += 8; break;
      case DataType.Text:   size += 2 + new TextEncoder().encode(String(values[i])).length; break;
      case DataType.Bool:   size += 1; break;
    }
  }

  const buf = new Uint8Array(size);
  buf[0] = 0;
  let offset = 1;

  for (let i = 0; i < schema.columns.length; i++) {
    const col = schema.columns[i];
    const val = values[i];

    switch (col.type) {
      case DataType.Int: {
        const n = Number(val) | 0;
        buf[offset]     = n & 0xff;
        buf[offset + 1] = (n >> 8) & 0xff;
        buf[offset + 2] = (n >> 16) & 0xff;
        buf[offset + 3] = (n >> 24) & 0xff;
        offset += 4;
        break;
      }
      case DataType.Float: {
        new DataView(buf.buffer, buf.byteOffset + offset, 8).setFloat64(0, Number(val), true);
        offset += 8;
        break;
      }
      case DataType.Text: {
        const encoded = new TextEncoder().encode(String(val));
        buf[offset] = encoded.length & 0xff;
        buf[offset + 1] = (encoded.length >> 8) & 0xff;
        buf.set(encoded, offset + 2);
        offset += 2 + encoded.length;
        break;
      }
      case DataType.Bool: {
        buf[offset] = val ? 1 : 0;
        offset += 1;
        break;
      }
    }
  }

  return buf;
}

export function deserializeRow(schema: Schema, data: Uint8Array, offset: number): { values: Value[]; deleted: boolean; rowLength: number } {
  const deleted = data[offset] !== 0;
  let pos = offset + 1;
  const values: Value[] = [];

  for (const col of schema.columns) {
    switch (col.type) {
      case DataType.Int: {
        values.push(
          (data[pos]       ) |
          (data[pos + 1] << 8) |
          (data[pos + 2] << 16) |
          (data[pos + 3] << 24)
        );
        pos += 4;
        break;
      }
      case DataType.Float: {
        values.push(new DataView(data.buffer, data.byteOffset + pos, 8).getFloat64(0, true));
        pos += 8;
        break;
      }
      case DataType.Text: {
        const len = data[pos] | (data[pos + 1] << 8);
        values.push(new TextDecoder().decode(data.subarray(pos + 2, pos + 2 + len)));
        pos += 2 + len;
        break;
      }
      case DataType.Bool: {
        values.push(data[pos] !== 0);
        pos += 1;
        break;
      }
    }
  }

  return { values, deleted, rowLength: pos - offset };
}
