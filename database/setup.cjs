const { createRequire } = require('module');
const backendRequire = createRequire(require('path').join(__dirname, '..', 'backend', 'package.json'));
const mysql = backendRequire('mysql2/promise');
const fs = require('fs');
const path = require('path');

const DB_NAME = process.env.DB_NAME || 'fithub_db';
const DB_HOST = process.env.DB_HOST || 'localhost';
const DB_USER = process.env.DB_USER || 'root';
const DB_PASSWORD = process.env.DB_PASSWORD || '';
const DB_PORT = parseInt(process.env.DB_PORT || '3306', 10);

async function run() {
  console.log(`\n=== FitHub Database Setup ===\n`);
  console.log(`Host: ${DB_HOST}:${DB_PORT}  User: ${DB_USER}  Database: ${DB_NAME}\n`);

  const conn = await mysql.createConnection({
    host: DB_HOST,
    port: DB_PORT,
    user: DB_USER,
    password: DB_PASSWORD,
    multipleStatements: false,
  });

  // 1. Create database
  console.log(`[1/3] Creating database "${DB_NAME}" ...`);
  await conn.query(`DROP DATABASE IF EXISTS \`${DB_NAME}\``);
  await conn.query(
    `CREATE DATABASE \`${DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
  );
  await conn.query(`USE \`${DB_NAME}\``);
  console.log(`      ✔ Database created.\n`);

  // 2. Run schema.sql
  console.log(`[2/3] Applying schema.sql ...`);
  const schemaPath = path.join(__dirname, 'schema.sql');
  let schemaSql = fs.readFileSync(schemaPath, 'utf8');

  // Replace old DB name references
  schemaSql = schemaSql.replace(/fitzone_db/gi, DB_NAME);

  // Remove CREATE DATABASE / USE lines (we already handled that)
  schemaSql = schemaSql.replace(/CREATE DATABASE.*?;\s*/gi, '');
  schemaSql = schemaSql.replace(/USE\s+`?[\w]+`?\s*;\s*/gi, '');

  const schemaStatements = parseSqlStatements(schemaSql);

  for (const stmt of schemaStatements) {
    try {
      await conn.query(stmt);
    } catch (err) {
      if (isDuplicateError(err)) {
        console.log(`      ⚠ Skipped (already exists): ${snippet(stmt)}`);
      } else {
        console.error(`      ✖ Error on: ${snippet(stmt)}`);
        console.error(`        ${err.message}`);
        throw err;
      }
    }
  }
  console.log(`      ✔ Schema applied.\n`);

  // 3. Run migration files in order
  console.log(`[3/3] Running migrations ...`);
  const migrationsDir = path.join(__dirname, 'migrations');

  if (!fs.existsSync(migrationsDir)) {
    console.log(`      No migrations directory found, skipping.\n`);
  } else {
    const files = fs
      .readdirSync(migrationsDir)
      .filter((f) => f.endsWith('.sql'))
      .sort((a, b) => {
        const numA = parseInt(a.split('_')[0], 10) || 0;
        const numB = parseInt(b.split('_')[0], 10) || 0;
        return numA - numB;
      });

    for (const file of files) {
      console.log(`      ▸ ${file}`);
      let sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
      sql = sql.replace(/fitzone_db/gi, DB_NAME);
      sql = sql.replace(/USE\s+`?[\w]+`?\s*;\s*/gi, '');

      const stmts = parseSqlStatements(sql);
      for (const stmt of stmts) {
        try {
          await conn.query(stmt);
          console.log(`        ✔ ${snippet(stmt)}`);
        } catch (err) {
          if (isDuplicateError(err)) {
            console.log(`        ⚠ Skipped (already exists): ${snippet(stmt)}`);
          } else {
            console.error(`        ✖ Error: ${err.message}`);
          }
        }
      }
    }
    console.log();
  }

  // Verify
  const [tables] = await conn.query('SHOW TABLES');
  console.log(`=== Done! ${tables.length} tables created in "${DB_NAME}" ===`);
  for (const row of tables) {
    const name = Object.values(row)[0];
    console.log(`    • ${name}`);
  }
  console.log();

  await conn.end();
}

/**
 * Parse a SQL file into individual executable statements,
 * handling DELIMITER blocks for triggers/procedures.
 */
function parseSqlStatements(sql) {
  const statements = [];
  let currentDelimiter = ';';
  let buffer = '';

  const lines = sql.split('\n');

  for (const line of lines) {
    const trimmed = line.trim();

    if (/^--/.test(trimmed) || trimmed === '') continue;

    const delimMatch = trimmed.match(/^DELIMITER\s+(\S+)\s*$/i);
    if (delimMatch) {
      if (buffer.trim()) {
        statements.push(buffer.trim());
        buffer = '';
      }
      currentDelimiter = delimMatch[1];
      continue;
    }

    buffer += line + '\n';

    if (currentDelimiter === ';') {
      // Split by semicolons, but be careful with strings
      const parts = splitBySemicolon(buffer);
      if (parts.length > 1) {
        for (let i = 0; i < parts.length - 1; i++) {
          const s = parts[i].trim();
          if (s) statements.push(s);
        }
        buffer = parts[parts.length - 1];
      }
    } else {
      const idx = buffer.indexOf(currentDelimiter);
      if (idx !== -1) {
        const s = buffer.substring(0, idx).trim();
        if (s) statements.push(s);
        buffer = buffer.substring(idx + currentDelimiter.length);
      }
    }
  }

  const remaining = buffer.trim();
  if (remaining && remaining !== ';') {
    statements.push(remaining.replace(/;$/, ''));
  }

  return statements.filter((s) => s.length > 0);
}

function splitBySemicolon(sql) {
  const parts = [];
  let current = '';
  let inString = false;
  let stringChar = '';
  let escaped = false;

  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];

    if (escaped) {
      current += ch;
      escaped = false;
      continue;
    }

    if (ch === '\\') {
      current += ch;
      escaped = true;
      continue;
    }

    if (inString) {
      current += ch;
      if (ch === stringChar) inString = false;
      continue;
    }

    if (ch === "'" || ch === '"') {
      inString = true;
      stringChar = ch;
      current += ch;
      continue;
    }

    if (ch === ';') {
      parts.push(current);
      current = '';
      continue;
    }

    current += ch;
  }

  parts.push(current);
  return parts;
}

function isDuplicateError(err) {
  const code = err.code || '';
  const errno = err.errno || 0;
  // ER_DUP_FIELDNAME (1060), ER_TABLE_EXISTS_ERROR (1050),
  // ER_DUP_KEYNAME (1061), ER_DUP_ENTRY (1062)
  return [1050, 1060, 1061, 1062].includes(errno) ||
    ['ER_DUP_FIELDNAME', 'ER_TABLE_EXISTS_ERROR', 'ER_DUP_KEYNAME', 'ER_DUP_ENTRY'].includes(code);
}

function snippet(sql) {
  const s = sql.replace(/\s+/g, ' ').trim();
  return s.length > 80 ? s.substring(0, 77) + '...' : s;
}

run().catch((err) => {
  console.error('\n✖ Setup failed:', err.message);
  process.exit(1);
});
