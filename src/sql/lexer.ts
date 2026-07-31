export enum TokenType {
  Create = 'CREATE',
  Table = 'TABLE',
  Insert = 'INSERT',
  Into = 'INTO',
  Values = 'VALUES',
  Select = 'SELECT',
  From = 'FROM',
  Where = 'WHERE',
  Delete = 'DELETE',
  Update = 'UPDATE',
  Set = 'SET',
  And = 'AND',
  Int = 'INT',
  Text = 'TEXT',
  Float = 'FLOAT',
  Bool = 'BOOL',
  Star = '*',
  Comma = ',',
  LParen = '(',
  RParen = ')',
  Semicolon = ';',
  Eq = '=',
  Neq = '!=',
  Lt = '<',
  Gt = '>',
  Lte = '<=',
  Gte = '>=',
  Identifier = 'IDENTIFIER',
  Number = 'NUMBER',
  String = 'STRING',
  EOF = 'EOF',
}

export interface Token {
  type: TokenType;
  value: string;
}

const KEYWORDS: Record<string, TokenType> = {
  CREATE: TokenType.Create,
  TABLE: TokenType.Table,
  INSERT: TokenType.Insert,
  INTO: TokenType.Into,
  VALUES: TokenType.Values,
  SELECT: TokenType.Select,
  FROM: TokenType.From,
  WHERE: TokenType.Where,
  DELETE: TokenType.Delete,
  UPDATE: TokenType.Update,
  SET: TokenType.Set,
  AND: TokenType.And,
  INT: TokenType.Int,
  TEXT: TokenType.Text,
  FLOAT: TokenType.Float,
  BOOL: TokenType.Bool,
};

export class Lexer {
  private pos = 0;

  constructor(private input: string) {}

  tokenize(): Token[] {
    const tokens: Token[] = [];

    while (this.pos < this.input.length) {
      const ch = this.input[this.pos];

      if (/\s/.test(ch)) {
        this.pos++;
        continue;
      }

      if (ch === ',') { tokens.push({ type: TokenType.Comma, value: ',' }); this.pos++; continue; }
      if (ch === '(') { tokens.push({ type: TokenType.LParen, value: '(' }); this.pos++; continue; }
      if (ch === ')') { tokens.push({ type: TokenType.RParen, value: ')' }); this.pos++; continue; }
      if (ch === ';') { tokens.push({ type: TokenType.Semicolon, value: ';' }); this.pos++; continue; }
      if (ch === '*') { tokens.push({ type: TokenType.Star, value: '*' }); this.pos++; continue; }

      if (ch === '!' && this.input[this.pos + 1] === '=') {
        tokens.push({ type: TokenType.Neq, value: '!=' }); this.pos += 2; continue;
      }
      if (ch === '<' && this.input[this.pos + 1] === '=') {
        tokens.push({ type: TokenType.Lte, value: '<=' }); this.pos += 2; continue;
      }
      if (ch === '>' && this.input[this.pos + 1] === '=') {
        tokens.push({ type: TokenType.Gte, value: '>=' }); this.pos += 2; continue;
      }

      if (ch === '=') { tokens.push({ type: TokenType.Eq, value: '=' }); this.pos++; continue; }
      if (ch === '<') { tokens.push({ type: TokenType.Lt, value: '<' }); this.pos++; continue; }
      if (ch === '>') { tokens.push({ type: TokenType.Gt, value: '>' }); this.pos++; continue; }

      if (ch === "'" || ch === '"') {
        const quote = ch;
        this.pos++;
        let str = '';
        while (this.pos < this.input.length && this.input[this.pos] !== quote) {
          str += this.input[this.pos];
          this.pos++;
        }
        if (this.pos < this.input.length) this.pos++;
        tokens.push({ type: TokenType.String, value: str });
        continue;
      }

      if (/\d/.test(ch) || (ch === '-' && /\d/.test(this.input[this.pos + 1]))) {
        let num = '';
        if (ch === '-') { num += '-'; this.pos++; }
        while (this.pos < this.input.length && /\d/.test(this.input[this.pos])) {
          num += this.input[this.pos];
          this.pos++;
        }
        if (this.pos < this.input.length && this.input[this.pos] === '.') {
          num += '.';
          this.pos++;
          while (this.pos < this.input.length && /\d/.test(this.input[this.pos])) {
            num += this.input[this.pos];
            this.pos++;
          }
        }
        tokens.push({ type: TokenType.Number, value: num });
        continue;
      }

      if (/[a-zA-Z_]/.test(ch)) {
        let ident = '';
        while (this.pos < this.input.length && /[a-zA-Z0-9_]/.test(this.input[this.pos])) {
          ident += this.input[this.pos];
          this.pos++;
        }
        const upper = ident.toUpperCase();
        const kw = KEYWORDS[upper];
        if (kw) {
          tokens.push({ type: kw, value: upper });
        } else {
          tokens.push({ type: TokenType.Identifier, value: ident });
        }
        continue;
      }

      throw new Error(`Unexpected character '${ch}' at position ${this.pos}`);
    }

    tokens.push({ type: TokenType.EOF, value: '' });
    return tokens;
  }
}
