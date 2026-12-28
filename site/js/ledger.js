// The purchase ledger: an SQLite database held in memory. All rules about
// what counts as a repeat and what adds up to what are in the .sql files.

export const SQL_FILES = [
  'schema',
  'import/add_names',
  'import/find_repeats',
  'import/add_purchases',
  'views/g1c_used',
  'views/g1c_list_price',
  'views/exchange_rates',
  'queries/totals',
  'queries/list_price_estimate',
  'queries/spending_over_time',
  'queries/g1c_price_history',
  'queries/pack_prices',
  'queries/item_costs',
  'queries/item_packs',
  'queries/by_year',
  'queries/payment_methods',
  'queries/all_purchases',
];

const SCHEMA_VERSION = 1;

function withPrefix(params) {
  return Object.fromEntries(Object.entries(params).map(([key, value]) => [`:${key}`, value]));
}

export class Ledger {
  #SQL;
  #sql;
  #db;

  /**
   * @param {object} SQL    sql.js module
   * @param {Record<string, string>} sql  contents of SQL_FILES by name
   * @param {Uint8Array} [saved]  a database written by toBytes()
   */
  constructor(SQL, sql, saved) {
    this.#SQL = SQL;
    this.#sql = sql;
    this.#db = new SQL.Database(saved);
    try {
      if (saved) this.#checkSaved();
      else this.#db.exec(sql.schema);
    } catch (error) {
      this.#db.close();
      throw error;
    }
    this.#connect();
  }

  #checkSaved() {
    const read = (pragma) => this.#db.exec(`PRAGMA ${pragma}`)[0].values[0][0];
    if (read('quick_check') !== 'ok') throw new Error('the file is damaged');
    if (read('user_version') !== SCHEMA_VERSION) throw new Error('it was made by a different version of this page');
  }

  /** Runs one of the files in sql/queries and returns its rows as objects. */
  query(name, params = {}) {
    return this.#select(`queries/${name}`, params);
  }

  get isEmpty() {
    return this.#db.exec('SELECT NOT EXISTS (SELECT 1 FROM purchases)')[0].values[0][0] === 1;
  }

  /**
   * Adds parsed rows. Rows the ledger already holds are returned in `repeats`
   * and left out, unless keepRepeats is set.
   */
  add(rows, { keepRepeats = false } = {}) {
    return this.#transaction(() => {
      this.#fillIncoming(rows);
      this.#db.exec(this.#sql['import/add_names']);

      const repeatIndexes = keepRepeats
        ? new Set()
        : new Set(this.#select('import/find_repeats').map((row) => row.line_no));
      const added = rows.filter((_, index) => !repeatIndexes.has(index));
      const repeats = rows.filter((_, index) => repeatIndexes.has(index));

      let importId = null;
      if (added.length) {
        this.#db.run('INSERT INTO imports DEFAULT VALUES');
        importId = this.#db.exec('SELECT last_insert_rowid()')[0].values[0][0];
        this.#db.run(
          this.#sql['import/add_purchases'],
          withPrefix({ import_id: importId, keep_repeats: keepRepeats ? 1 : 0 }),
        );
        if (this.#db.getRowsModified() !== added.length) {
          throw new Error('Some purchases could not be stored.');
        }
      }

      this.#db.run('DELETE FROM incoming');
      return { importId, added, repeats };
    });
  }

  /** Removes everything a paste added. Only safe for the latest paste. */
  undo(importId) {
    this.#transaction(() => {
      this.#db.run('DELETE FROM purchases WHERE import_id = ?', [importId]);
      this.#db.run('DELETE FROM imports WHERE import_id = ?', [importId]);
    });
  }

  /** Runs SQL typed by the user on a throwaway copy, so it cannot change the ledger. */
  runOnCopy(text, maxRows = 200) {
    const copy = new this.#SQL.Database(this.toBytes());
    try {
      this.#addViews(copy);
      let result = { columns: [], values: [], hasMore: false };
      for (const statement of copy.iterateStatements(text)) {
        const columns = statement.getColumnNames();
        const values = [];
        while (values.length <= maxRows && statement.step()) values.push(statement.get());
        if (columns.length) {
          result = { columns, values: values.slice(0, maxRows), hasMore: values.length > maxRows };
        }
      }
      return result;
    } finally {
      copy.close();
    }
  }

  /** The database as an .sqlite file. */
  toBytes() {
    const bytes = this.#db.export();
    this.#connect(); // export() may reopen the database
    return bytes;
  }

  /** The ledger as text that can be pasted back in. */
  toText() {
    return this.query('all_purchases')
      .map((row) => [row.purchase, row.price, row.payment, row.date_purchased].join('\t'))
      .join('\n');
  }

  close() {
    this.#db.close();
  }

  /** Sets up what belongs to the connection and is not saved in the file. */
  #connect() {
    this.#db.run('PRAGMA foreign_keys = ON');
    this.#addViews(this.#db);
  }

  #addViews(db) {
    db.exec(this.#sql['views/g1c_used']);
    db.exec(this.#sql['views/g1c_list_price']); // reads g1c_used
    db.exec(this.#sql['views/exchange_rates']);
  }

  #select(name, params = {}) {
    const statement = this.#db.prepare(this.#sql[name], withPrefix(params));
    const rows = [];
    while (statement.step()) rows.push(statement.getAsObject());
    statement.free();
    return rows;
  }

  #fillIncoming(rows) {
    const insert = this.#db.prepare('INSERT INTO incoming VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
    rows.forEach((row, index) => {
      insert.run([
        index, row.kind, row.item, row.method, row.boughtOn, row.priceCents, row.g1cIn, row.g1cOut,
      ]);
    });
    insert.free();
  }

  #transaction(work) {
    this.#db.run('BEGIN');
    try {
      const result = work();
      this.#db.run('COMMIT');
      return result;
    } catch (error) {
      this.#db.run('ROLLBACK');
      throw error;
    }
  }
}
