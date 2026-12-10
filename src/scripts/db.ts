import { runSchema, runSeed, db, pool } from "../db.js";

const action = process.argv[2] || "init";

async function main() {
  try {
    switch (action) {
      case "init":
      case "migrate":
        console.log("⚡ Menjalankan schema migrasi database MySQL...");
        await runSchema();
        console.log("✅ Schema database berhasil diterapkan.");
        break;

      case "seed":
        console.log("🌱 Menjalankan data seeding...");
        await runSeed();
        console.log("✅ Data seed berhasil diterapkan.");
        break;

      case "reset":
        console.log("⚠️ Melakukan reset database...");
        await db.execute("SET FOREIGN_KEY_CHECKS = 0");
        const tables = [
          "grade_question_items",
          "grade_reviews",
          "password_reset_tokens",
          "notifications",
          "assignment_submissions",
          "assignments",
          "attendances",
          "attendance_sessions",
          "grades",
          "class_enrollments",
          "classes",
          "students",
          "lecturers",
          "admins",
        ];
        for (const t of tables) {
          await db.execute(`DROP TABLE IF EXISTS \`${t}\``);
        }
        await db.execute("SET FOREIGN_KEY_CHECKS = 1");
        console.log("🗑️ Semua tabel berhasil di-drop.");
        await runSchema();
        console.log("✅ Schema berhasil dibuat ulang.");
        await runSeed();
        console.log("✅ Data seed berhasil diisi ulang.");
        break;

      default:
        console.log("Perintah tidak dikenal. Gunakan: init | seed | reset");
    }
  } catch (err: any) {
    console.error("Gagal menjalankan operasi database:", err.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

main();
