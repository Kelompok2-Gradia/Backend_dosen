import mysql, { Pool, PoolConnection, ResultSetHeader, RowDataPacket } from "mysql2/promise";
import path from "path";
import fs from "fs";
import dotenv from "dotenv";

const currentFileDir = typeof __dirname !== "undefined" ? __dirname : process.cwd();
const backendRootDir = path.resolve(currentFileDir, "..");

const envFile = path.resolve(backendRootDir, ".env");
if (fs.existsSync(envFile)) {
  dotenv.config({ path: envFile });
} else {
  dotenv.config();
}

const DB_HOST = process.env.DB_HOST || "127.0.0.1";
const DB_PORT = Number(process.env.DB_PORT || 3306);
const DB_USER = process.env.DB_USER || "root";
const DB_PASSWORD = process.env.DB_PASSWORD || "";
const DB_NAME = process.env.DB_NAME || "gradia_db";

export const pool: Pool = mysql.createPool({
  host: DB_HOST,
  port: DB_PORT,
  user: DB_USER,
  password: DB_PASSWORD,
  database: DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  multipleStatements: true,
  timezone: "+07:00",
});

export const db = {
  pool,

  async query<T = any>(sql: string, params: any[] = []): Promise<T[]> {
    const [rows] = await pool.query<RowDataPacket[]>(sql, params);
    return rows as T[];
  },

  async queryOne<T = any>(sql: string, params: any[] = []): Promise<T | undefined> {
    const rows = await this.query<T>(sql, params);
    return rows[0];
  },

  async execute(sql: string, params: any[] = []): Promise<ResultSetHeader> {
    const [result] = await pool.execute<ResultSetHeader>(sql, params);
    return result;
  },

  async exec(sql: string): Promise<void> {
    await pool.query(sql);
  },

  async getConnection(): Promise<PoolConnection> {
    return pool.getConnection();
  },
};

function getDatabaseFilePath(filename: string): string {
  const directPath = path.resolve(backendRootDir, "database", filename);
  if (fs.existsSync(directPath)) return directPath;

  const cwdPath = path.resolve(process.cwd(), "database", filename);
  if (fs.existsSync(cwdPath)) return cwdPath;

  return directPath;
}

async function ensureDatabaseExists(): Promise<void> {
  const conn = await mysql.createConnection({
    host: DB_HOST,
    port: DB_PORT,
    user: DB_USER,
    password: DB_PASSWORD,
  });
  try {
    await conn.query(
      `CREATE DATABASE IF NOT EXISTS \`${DB_NAME.replace(/`/g, "")}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
  } finally {
    await conn.end();
  }
}

export async function runSchema(): Promise<void> {
  const schemaPath = getDatabaseFilePath("schema.sql");
  if (fs.existsSync(schemaPath)) {
    const schemaSql = fs.readFileSync(schemaPath, "utf-8");
    await db.exec(schemaSql);
  } else {
    console.warn("⚠️ Warning: File schema.sql tidak ditemukan di", schemaPath);
  }
}

export async function runSeed(): Promise<void> {
  const seedPath = getDatabaseFilePath("seed.sql");
  if (fs.existsSync(seedPath)) {
    const seedSql = fs.readFileSync(seedPath, "utf-8");
    await db.exec(seedSql);
  } else {
    console.warn("⚠️ Warning: File seed.sql tidak ditemukan di", seedPath);
  }
}

export async function initDatabase(): Promise<void> {
  await ensureDatabaseExists();
  await runSchema();

  try {
    const row = await db.queryOne<{ count: number }>("SELECT COUNT(id) as count FROM admins");
    const adminCount = row?.count || 0;
    if (adminCount === 0) {
      console.log("🌱 Database kosong terdeteksi. Menjalankan seed data otomatis...");
      await runSeed();
      console.log("✅ Seed data berhasil diterapkan.");
    }

    const underfilled = await db.queryOne<{ count: number }>(
      `SELECT COUNT(*) as count FROM (
         SELECT c.id, COUNT(ce.id) as enrolled_count
         FROM classes c
         LEFT JOIN class_enrollments ce ON c.id = ce.class_id
         GROUP BY c.id
         HAVING enrolled_count < 30
       ) as sub`
    );

    if (underfilled && underfilled.count > 0) {
      const { seedClassesWithMin30Students } = await import("./scripts/seed-30-students.js");
      await seedClassesWithMin30Students();
    }
  } catch (err: any) {
    console.error("Gagal memeriksa atau menjalankan seed:", err.message);
  }
}
