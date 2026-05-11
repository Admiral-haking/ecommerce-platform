#!/usr/bin/env node
/**
 * Simple MongoDB backup script.
 * - Loads MONGO_URI from a specified env file (default: .env.production)
 * - Connects to the database
 * - Exports each collection as JSONL into backups/mongo-<db>-<timestamp>/
 */
const fs = require('fs');
const path = require('path');
const { MongoClient } = require('mongodb');

function parseEnvFile(filePath) {
  const result = {};
  if (!fs.existsSync(filePath)) return result;
  const content = fs.readFileSync(filePath, 'utf8');
  content.split(/\r?\n/).forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) return;
    const match = trimmed.match(/^(\w+)\s*=\s*(.*)$/);
    if (!match) return;
    const key = match[1];
    let val = match[2];
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    result[key] = val;
  });
  return result;
}

function envOrFile(key, envFromFile) {
  return process.env[key] || envFromFile[key];
}

async function ensureDir(dir) {
  await fs.promises.mkdir(dir, { recursive: true });
}

function nowStamp() {
  const d = new Date();
  const pad = (n) => `${n}`.padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

async function main() {
  const envFile = process.argv[2] || '.env.production';
  const excludeArg = process.argv[3] || '';
  const exclude = new Set(
    excludeArg
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );
  const envPath = path.resolve(process.cwd(), envFile);
  const envFromFile = parseEnvFile(envPath);

  const mongoUri = envOrFile('MONGO_URI', envFromFile);
  if (!mongoUri) {
    console.error(`[backup-mongo] MONGO_URI is not set (looked in process.env and ${envFile})`);
    process.exit(1);
  }

  let client;
  try {
    console.log(`[backup-mongo] Connecting to ${mongoUri.replace(/:[^@]*@/, ':****@')}`);
    client = await MongoClient.connect(mongoUri, { serverSelectionTimeoutMS: 15000 });
  } catch (err) {
    console.error('[backup-mongo] Failed to connect:', err?.message || err);
    process.exit(2);
  }

  try {
    const db = client.db();
    const dbName = db.databaseName || 'database';
    const stamp = nowStamp();
    const outDir = path.resolve(process.cwd(), 'backups', `mongo-${dbName}-${stamp}`);
    await ensureDir(outDir);

    console.log(`[backup-mongo] Listing collections in '${dbName}'...`);
    const collections = await db.listCollections().toArray();
    if (!collections.length) {
      console.log('[backup-mongo] No collections found. Nothing to export.');
      return;
    }

    for (const col of collections) {
      const name = col.name;
      if (exclude.has(name)) {
        console.log(`[backup-mongo] Skipping collection '${name}' (excluded)`);
        continue;
      }
      const filePath = path.join(outDir, `${name}.jsonl`);
      console.log(`[backup-mongo] Exporting collection '${name}' -> ${filePath}`);

      const stream = fs.createWriteStream(filePath, { flags: 'w' });
      const cursor = db.collection(name).find({}, { timeout: false });
      let count = 0;
      try {
        while (await cursor.hasNext()) {
          const doc = await cursor.next();
          stream.write(JSON.stringify(doc) + '\n');
          count++;
          if (count % 1000 === 0) {
            process.stdout.write(`\r[backup-mongo] ${name}: ${count} docs...`);
          }
        }
        process.stdout.write(`\r[backup-mongo] ${name}: ${count} docs.\n`);
      } finally {
        await cursor.close();
        stream.end();
      }
    }

    console.log(`[backup-mongo] Backup complete at ${path.relative(process.cwd(), outDir)}`);
  } catch (err) {
    console.error('[backup-mongo] Error during export:', err?.message || err);
    process.exit(3);
  } finally {
    await client.close();
  }
}

main().catch((err) => {
  console.error('[backup-mongo] Unhandled error:', err);
  process.exit(99);
});
