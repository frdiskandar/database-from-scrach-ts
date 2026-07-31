# build_owndb_ts — Belajar Membangun Database dari Nol (RDBMS mini ala SQLite)

Proyek belajar untuk memahami **cara kerja database dari bottom ke top**: dari file biner di disk, halaman (page), serialisasi record, hingga SQL parser dan executor. Ditulis dalam TypeScript, tanpa library eksternal.

## Fitur

- **Persistent storage**: data disimpan di satu file biner `db.bin`
- **Page-based**: file dibagi menjadi halaman berukuran 4096 byte (seperti SQLite)
- **Schema**: tiap tabel punya kolom dengan tipe `INT`, `FLOAT`, `TEXT`, `BOOL`
- **SQL subset**:
  ```sql
  CREATE TABLE users (id INT, name TEXT, age INT, active BOOL);
  INSERT INTO users VALUES (1, 'Alice', 30, true);
  SELECT * FROM users;
  SELECT name, age FROM users WHERE age > 25;
  SELECT name FROM users WHERE active = true AND age >= 30;
  DELETE FROM users WHERE id = 2;
  UPDATE users SET age = 31, name = 'Alicia' WHERE id = 1;
  ```
- **Soft delete**: row yang dihapus ditandai (deleted flag), bukan langsung dihapus dari file — sama seperti versi C-nya (`miniDatabase.learn.c`)

---

## Alur Berpikir: Database dari Bottom ke Top

Kunci memahami database adalah: **setiap lapisan hanya bicara dengan lapisan tepat di bawahnya**. Data mengalir bolak-balik antara disk dan SQL yang kamu ketik.

```
┌─────────────────────────────────────────────────────┐
│ 1. CLI / REPL  (main.ts)                            │
│    "SELECT name FROM users WHERE age > 25"          │
└──────────────────────────┬──────────────────────────┘
                           │ string
┌──────────────────────────▼──────────────────────────┐
│ 2. SQL Lexer  (sql/lexer.ts)                        │
│    string → token: SELECT name FROM users WHERE...  │
└──────────────────────────┬──────────────────────────┘
                           │ Token[]
┌──────────────────────────▼──────────────────────────┐
│ 3. SQL Parser (sql/parser.ts)                       │
│    Token[] → AST: SelectStmt {columns, table, where}│
└──────────────────────────┬──────────────────────────┘
                           │ Statement (AST)
┌──────────────────────────▼──────────────────────────┐
│ 4. Query Executor (executor/executor.ts)            │
│    scan semua page tabel, filter WHERE, pilih kolom │
└──────────────────────────┬──────────────────────────┘
                           │ baca/tulis row
┌──────────────────────────▼──────────────────────────┐
│ 5. Storage Engine (storage/)                        │
│    row-format: serialize/deserialize row ↔ bytes    │
│    pager: cache page, baca/tulis page ke file       │
│    page: buffer 4096B + header                      │
└──────────────────────────┬──────────────────────────┘
                           │ read/write chunk 4096B
┌──────────────────────────▼──────────────────────────┐
│ 6. Disk  (db.bin)                                   │
│    satu file biner, terbagi jadi banyak page        │
└─────────────────────────────────────────────────────┘
```

### Kenapa berlapis?

- Kalau executor langsung menyentuh disk byte-by-byte, code-nya berantakan dan lambat (tiap baca = 1 syscall).
- Pager jadi "perantara": baca disk sekali per page (4096B), simpan di cache, lalu lapisan atas tinggal baca dari memori.
- Parser tidak peduli bagaimana data disimpan. Executor tidak peduli bagaimana SQL ditulis. Masing-masing punya 1 tanggung jawab.

---

## Struktur Folder

```
build_owndb_ts/
├── package.json          # npm, type: module, script: npm start
├── tsconfig.json         # strict mode
├── db.bin                # file database (auto-dibuat saat pertama jalan)
└── src/
    ├── main.ts           # REPL: baca SQL dari terminal, cetak hasil
    ├── database.ts       # Facade — pintu masuk: open/close/execute, simpan schema
    ├── types.ts          # Semua tipe: DataType, Column, Schema, Row, AST nodes
    ├── storage/          # ⬅ lapisan paling bawah (storage engine)
    │   ├── page.ts       #   Page: buffer 4096B + baca/tulis header
    │   ├── pager.ts      #   Pager: cache page + I/O ke file
    │   └── row-format.ts #   serialize/deserialize row ↔ bytes
    ├── sql/              # ⬅ lapisan parsing
    │   ├── lexer.ts      #   string → Token[]
    │   └── parser.ts     #   Token[] → AST
    └── executor/         # ⬅ lapisan eksekusi
        └── executor.ts   #   AST → operasi storage + filter WHERE
```

---

## Cara Menjalankan

```bash
cd belajar_c/build_owndb_ts
npm install        # sekali saja
npm start          # mulai REPL
```

Atau langsung jalankan file TypeScript:

```bash
npx tsx src/main.ts
```

Contoh sesi:

```
$ npm start
SimpleDB — belajar database from scratch
Enter SQL or type "exit" to quit

> CREATE TABLE users (id INT, name TEXT, age INT, active BOOL);
Table 'users' created
> INSERT INTO users VALUES (1, 'Alice', 30, true);
1 row(s) affected
> INSERT INTO users VALUES (2, 'Bob', 25, false);
1 row(s) affected
> SELECT * FROM users;
id | name | age | active
------------------------
1 | Alice | 30 | true
2 | Bob | 25 | false
> SELECT name FROM users WHERE age > 26;
name
----
Alice
> exit
```

Data persisten: jalankan lagi `npm start`, lalu `SELECT * FROM users;` — datanya masih ada.

---

## Format Penyimpanan di File (`db.bin`)

### Page 0 — Header Page (menyimpan schema)

```
┌────────────────────────────────────────┐
│ [page header 9B]                       │
│ [jumlah tabel: 2B]                     │
│ per tabel:                             │
│   [len nama:1B][nama] [firstPage:4B]   │
│   [jumlah kolom:1B]                    │
│   per kolom: [len:1B][nama][tipe:1B]   │
└────────────────────────────────────────┘
```

`firstPage` menunjuk ke page data pertama milik tabel tsb.

### Page Data (1+ per tabel, tersambung linked list)

Header 9 byte yang sama untuk semua page:

| Offset | Ukuran | Isi |
|--------|--------|-----|
| 0 | 1B | `type`: 0 = header, 1 = data |
| 1 | 2B | `freeOffset`: posisi awal ruang kosong |
| 3 | 2B | `recordCount`: jumlah row di page ini |
| 5 | 4B | `nextPage`: page data berikutnya (0 = habis) |

Lalu row-row tersusun berurutan:

```
[deleted:1B][kolom1 bytes][kolom2 bytes]...
```

Tipe kolom dikodekan sesuai schema (bukan di dalam row):

| Tipe | Byte |
|------|------|
| INT | 4B little-endian |
| FLOAT | 8B IEEE 754 |
| TEXT | 2B panjang + isi UTF-8 |
| BOOL | 1B (0/1) |

> Satu page penuh → alokasikan page baru, sambungkan via `nextPage`. Inilah kenapa tabel bisa menyimpan tak terbatas row meskipun tiap page hanya 4096 byte.

### INSERT memilih page dengan aturan sederhana

1. Cek page-page yang ada (ikut `nextPage`): mana yang muat? `4096 - freeOffset >= ukuran row`
2. Tidak ada yang muat → `allocatePage()` baru + sambungkan ke page terakhir
3. Tulis row di `freeOffset`, geser `freeOffset`, naikkan `recordCount`

---

## Cara Kerja 5 Perintah (alur berfikir eksekusi)

### CREATE TABLE
1. Parser baca kolom + tipe
2. Executor simpan `Schema` ke map in-memory
3. `database.ts` tulis schema ke page 0 (header page)

### INSERT
1. Cast nilai sesuai tipe kolom (`'30'` string → `30` number)
2. `serializeRow()` ubah row → bytes
3. Cari page yang muat (atau buat baru)
4. Tulis bytes + update `freeOffset` & `recordCount`

### SELECT (dengan WHERE)
1. Loop semua page tabel (ikuti `nextPage`)
2. `deserializeRow()` ubah bytes → nilai JS
3. Lewati row dengan `deleted == 1`
4. `evalWhere()` cek tiap kondisi, `AND` = semua harus true
5. Project: ambil kolom yang diminta saja

### DELETE (dengan WHERE)
1. Loop row seperti SELECT
2. Yang cocok dengan WHERE → set byte pertama row jadi `1` (deleted flag)
3. Row tidak hilang dari file, cuma "tidak terlihat" di SELECT

### UPDATE
1. Loop row, cari yang cocok WHERE
2. **Tandai row lama sebagai deleted** (karena row baru bisa lebih panjang dari yang lama)
3. **INSERT row baru** dengan nilai yang sudah diubah (reuse mekanisme insert)
4. `affected` = jumlah row yang di-update

> Inilah trik penting: UPDATE = DELETE + INSERT. Solusi simpel agar kita tidak perlu "memendekkan/memanjangkan" row di tengah page.

---

## Bahan Ajar: Peta Konsep

### 1. Storage Engine (mulai dari sini, paling mendasar)
| Konsep | File | Pelajaran |
|--------|------|-----------|
| Page / fixed-size buffer | `storage/page.ts` | Kenapa disk dibagi jadi blok 4096B? Karena baca besar-besaran lebih cepat |
| Pager + cache | `storage/pager.ts` | In-memory cache, dirty page, flush ke disk saat close |
| Serialisasi | `storage/row-format.ts` | Bagaimana object (row) dikonversi ke byte dan kembali lagi |

**Latihan**: buka `db.bin` dengan `xxd db.bin | head` setelah insert beberapa row. Bandingkan byte-nya dengan yang ditulis `serializeRow`.

### 2. SQL Parsing
| Konsep | File | Pelajaran |
|--------|------|-----------|
| Tokenizing | `sql/lexer.ts` | Memecah teks jadi unit-unit kecil (kata kunci, angka, string) |
| Recursive parsing | `sql/parser.ts` | Token → struktur (AST) berdasarkan pola grammar |
| AST | `types.ts` | Representasi terstruktur dari query |

**Latihan**: log hasil `tokenize("SELECT name FROM users WHERE age > 25")` dan lihat urutan token.

### 3. Eksekusi Query
| Konsep | File | Pelajaran |
|--------|------|-----------|
| Executor | `executor/executor.ts` | Jalanin AST: full scan, filter, project |
| Soft delete | `executor/executor.ts` (DELETE/UPDATE) | Tidak pernah benar-benar menghapus byte |
| WHERE eval | `executor/executor.ts` | Evaluasi kondisi per row |

**Latihan**: coba `SELECT * FROM users WHERE age < 30` dan `>=`; lalu gabung dengan `AND` dua kondisi.

---

## Alur Sebuah Query Secara Detail

Ambil `SELECT name FROM users WHERE age > 25`:

```
1. main.ts        db.execute("SELECT name FROM users WHERE age > 25")
2. database.ts    execute() → Lexer → Parser → Executor
3. lexer.ts       [SELECT, name, FROM, users, WHERE, age, >, 25, EOF]
4. parser.ts      SelectStmt {
                    columns: ['name'],
                    tableName: 'users',
                    where: { conditions: [{ column:'age', op:'>', value:25 }] }
                  }
5. executor.ts    select():
                    - schema = getSchema('users')        → dapat kolom + firstPage
                    - loop pages dari firstPage → nextPage
                    - deserializeRow per row
                    - skip deleted
                    - evalWhere: values[age] > 25 ?
                    - project: ambil hanya kolom 'name'
                    - kumpulkan jadi Row[]
6. main.ts        cetak tabel hasil
```

Semua query (INSERT/DELETE/UPDATE) mengikuti pola yang sama: **parsing → eksekusi atas page-page**.

---

## Batasan & Ide Pengembangan Selanjutnya

Proyek ini sengaja dibuat minimal agar mudah dipelajari. Untuk mendalami:

- [ ] **Transaksi / atomicity** — semua perubahan harus sukses atau tidak sama sekali
- [ ] **B-Tree index** — pengganti full scan agar pencarian cepat (ini jantung SQLite)
- [ ] **Primary key & auto-increment**
- [ ] **JOIN antar tabel**
- [ ] **ORDER BY / LIMIT**
- [ ] **Memory pager dengan eviction** (misal LRU) — sekarang semua page selalu di cache
- [ ] **Reuse slot deleted** — sekarang row baru selalu ditambahkan di akhir page

---

## Referensi

- Versi C dari proyek ini: `belajar_c/12Projects/miniDatabase.learn.c` (binary file DB dengan konsep header + record yang sama)
- Urutan belajar data structure terkait: `belajar_c/12Projects/chalange.txt`
- Konsep riil yang ditiru: SQLite (page-based, b-tree, soft-delete lewat freepage)
# database-from-scrach-ts
