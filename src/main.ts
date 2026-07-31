import { Database } from './database.js';
import { QueryResult } from './types.js';
import * as readline from 'node:readline';

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const db = new Database();
db.open('db.bin');

function printResult(r: QueryResult): void {
  switch (r.type) {
    case 'create':
      if (r.message) console.log(r.message);
      break;
    case 'insert':
    case 'delete':
    case 'update':
      console.log(`${r.affected} row(s) affected`);
      break;
    case 'select':
      if (!r.rows || r.rows.length === 0) {
        console.log('(0 rows)');
        return;
      }
      if (r.columns) {
        console.log(r.columns.join(' | '));
        console.log('-'.repeat(r.columns.join(' | ').length));
      }
      for (const row of r.rows) {
        console.log(row.values.map(v => String(v)).join(' | '));
      }
      break;
  }
}

console.log('SimpleDB — belajar database from scratch');
console.log('Enter SQL or type "exit" to quit\n');

function repl(): void {
  rl.question('> ', (line) => {
    const s = line.trim();
    if (!s) return repl();
    if (s.toLowerCase() === 'exit' || s.toLowerCase() === '.quit') {
      db.close();
      rl.close();
      return;
    }
    try {
      printResult(db.execute(s));
    } catch (e: any) {
      console.error(`Error: ${e.message}`);
    }
    repl();
  });
}

repl();
