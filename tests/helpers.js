import { readFileSync } from 'node:fs';
import initSqlJs from 'sql.js';
import { Ledger, SQL_FILES } from '../site/js/ledger.js';

export const read = (path) => readFileSync(new URL(`../site/${path}`, import.meta.url), 'utf8');

// Made-up purchases with both kinds of rows.
export const PURCHASES = readFileSync(new URL('purchases.txt', import.meta.url), 'utf8');

const SQL = await initSqlJs();
const sql = Object.fromEntries(SQL_FILES.map((name) => [name, read(`sql/${name}.sql`)]));

export const newLedger = (saved) => new Ledger(SQL, sql, saved);
