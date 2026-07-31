import { Token, TokenType } from './lexer.js';
import { Statement, Column, DataType, Value, WhereClause, Condition, Assignment } from '../types.js';

export class Parser {
  private pos = 0;

  constructor(private tokens: Token[]) {}

  private peek(): Token {
    return this.tokens[this.pos];
  }

  private advance(): Token {
    return this.tokens[this.pos++];
  }

  private expect(type: TokenType): Token {
    const t = this.advance();
    if (t.type !== type) {
      throw new Error(`Expected ${type} but got ${t.type} ('${t.value}')`);
    }
    return t;
  }

  private match(type: TokenType): boolean {
    if (this.peek().type === type) {
      this.advance();
      return true;
    }
    return false;
  }

  parse(): Statement {
    switch (this.peek().type) {
      case TokenType.Create: return this.parseCreate();
      case TokenType.Insert: return this.parseInsert();
      case TokenType.Select: return this.parseSelect();
      case TokenType.Delete: return this.parseDelete();
      case TokenType.Update: return this.parseUpdate();
      default: throw new Error(`Unexpected token ${this.peek().type} '${this.peek().value}'`);
    }
  }

  private parseCreate(): Statement {
    this.expect(TokenType.Create);
    this.expect(TokenType.Table);
    const tableName = this.expect(TokenType.Identifier).value;
    this.expect(TokenType.LParen);

    const columns: Column[] = [];
    while (this.peek().type !== TokenType.RParen) {
      const name = this.expect(TokenType.Identifier).value;
      const typeToken = this.advance();
      let type: DataType;
      switch (typeToken.type) {
        case TokenType.Int:   type = DataType.Int; break;
        case TokenType.Float: type = DataType.Float; break;
        case TokenType.Text:  type = DataType.Text; break;
        case TokenType.Bool:  type = DataType.Bool; break;
        default: throw new Error(`Unexpected type ${typeToken.type} '${typeToken.value}'`);
      }
      columns.push({ name, type });
      if (this.peek().type === TokenType.Comma) this.advance();
    }
    this.expect(TokenType.RParen);
    this.match(TokenType.Semicolon);

    return { type: 'create_table', tableName, columns };
  }

  private parseInsert(): Statement {
    this.expect(TokenType.Insert);
    this.expect(TokenType.Into);
    const tableName = this.expect(TokenType.Identifier).value;
    this.expect(TokenType.Values);
    this.expect(TokenType.LParen);

    const values: Value[] = [];
    while (this.peek().type !== TokenType.RParen) {
      values.push(this.parseValue());
      if (this.peek().type === TokenType.Comma) this.advance();
    }
    this.expect(TokenType.RParen);
    this.match(TokenType.Semicolon);

    return { type: 'insert', tableName, values };
  }

  private parseSelect(): Statement {
    this.expect(TokenType.Select);

    const columns: string[] = [];
    if (this.peek().type === TokenType.Star) {
      this.advance();
      columns.push('*');
    } else {
      columns.push(this.expect(TokenType.Identifier).value);
      while (this.peek().type === TokenType.Comma) {
        this.advance();
        columns.push(this.expect(TokenType.Identifier).value);
      }
    }

    this.expect(TokenType.From);
    const tableName = this.expect(TokenType.Identifier).value;

    let where: WhereClause | null = null;
    if (this.peek().type === TokenType.Where) {
      this.advance();
      where = this.parseWhere();
    }

    this.match(TokenType.Semicolon);
    return { type: 'select', columns, tableName, where };
  }

  private parseDelete(): Statement {
    this.expect(TokenType.Delete);
    this.expect(TokenType.From);
    const tableName = this.expect(TokenType.Identifier).value;

    let where: WhereClause | null = null;
    if (this.peek().type === TokenType.Where) {
      this.advance();
      where = this.parseWhere();
    }

    this.match(TokenType.Semicolon);
    return { type: 'delete', tableName, where };
  }

  private parseUpdate(): Statement {
    this.expect(TokenType.Update);
    const tableName = this.expect(TokenType.Identifier).value;
    this.expect(TokenType.Set);

    const assignments: Assignment[] = [];
    while (true) {
      const column = this.expect(TokenType.Identifier).value;
      this.expect(TokenType.Eq);
      const value = this.parseValue();
      assignments.push({ column, value });
      if (this.peek().type !== TokenType.Comma) break;
      this.advance();
    }

    let where: WhereClause | null = null;
    if (this.peek().type === TokenType.Where) {
      this.advance();
      where = this.parseWhere();
    }

    this.match(TokenType.Semicolon);
    return { type: 'update', tableName, assignments, where };
  }

  private parseWhere(): WhereClause {
    const conditions: Condition[] = [];
    while (true) {
      const column = this.expect(TokenType.Identifier).value;
      const opToken = this.advance();
      let op: '=' | '!=' | '<' | '>' | '<=' | '>=';
      switch (opToken.type) {
        case TokenType.Eq:  op = '='; break;
        case TokenType.Neq: op = '!='; break;
        case TokenType.Lt:  op = '<'; break;
        case TokenType.Gt:  op = '>'; break;
        case TokenType.Lte: op = '<='; break;
        case TokenType.Gte: op = '>='; break;
        default: throw new Error(`Unexpected operator ${opToken.type}`);
      }
      const value = this.parseValue();
      conditions.push({ column, op, value });
      if (this.peek().type !== TokenType.And) break;
      this.advance();
    }
    return { conditions };
  }

  private parseValue(): Value {
    const t = this.advance();
    switch (t.type) {
      case TokenType.Number:
        return t.value.includes('.') ? parseFloat(t.value) : parseInt(t.value, 10);
      case TokenType.String:
        return t.value;
      case TokenType.Identifier:
        if (t.value.toUpperCase() === 'TRUE') return true;
        if (t.value.toUpperCase() === 'FALSE') return false;
        throw new Error(`Unexpected identifier '${t.value}'`);
      default:
        throw new Error(`Unexpected token ${t.type} for value`);
    }
  }
}
