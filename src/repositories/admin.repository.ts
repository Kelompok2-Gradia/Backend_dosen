import { db } from "../db.js";

export interface AdminRecord {
  id: number;
  username: string;
  email: string;
  password_hash: string;
  name: string;
  role: string;
  created_at: string;
}

export class AdminRepository {
  async findByUsernameOrEmail(identifier: string): Promise<AdminRecord | null> {
    const row = await db.queryOne<AdminRecord>(
      `SELECT id, username, email, password_hash, name, role, created_at
       FROM admins
       WHERE username = ? OR email = ?`,
      [identifier.trim(), identifier.trim()]
    );
    return row || null;
  }

  async findById(id: number): Promise<Omit<AdminRecord, "password_hash"> | null> {
    const row = await db.queryOne<Omit<AdminRecord, "password_hash">>(
      `SELECT id, username, email, name, role, created_at
       FROM admins
       WHERE id = ?`,
      [id]
    );
    return row || null;
  }

  async getDashboardStats() {
    const totalLecturers = (await db.queryOne<{ count: number }>("SELECT COUNT(id) as count FROM lecturers"))?.count || 0;
    const activeLecturers =
      (await db.queryOne<{ count: number }>("SELECT COUNT(id) as count FROM lecturers WHERE status = 'active' OR status IS NULL"))?.count || 0;
    const totalClasses = (await db.queryOne<{ count: number }>("SELECT COUNT(id) as count FROM classes"))?.count || 0;
    const totalStudents = (await db.queryOne<{ count: number }>("SELECT COUNT(id) as count FROM students"))?.count || 0;
    const totalGrades = (await db.queryOne<{ count: number }>("SELECT COUNT(id) as count FROM grades"))?.count || 0;

    const recentLecturers = await db.query(
      `SELECT l.id, l.nidn, l.name, l.email, l.status, l.created_at,
              COUNT(c.id) as class_count
       FROM lecturers l
       LEFT JOIN classes c ON l.id = c.lecturer_id
       GROUP BY l.id
       ORDER BY l.id DESC
       LIMIT 5`
    );

    const recentClasses = await db.query<any>(
      `SELECT c.id, c.code, c.title, c.sks, c.prodi, c.semester,
              c.lecturer_id,
              l.name as lecturer_name,
              l.title_prefix as lecturer_title_prefix,
              l.title_suffix as lecturer_title_suffix,
              COUNT(ce.id) as student_count
       FROM classes c
       JOIN lecturers l ON c.lecturer_id = l.id
       LEFT JOIN class_enrollments ce ON c.id = ce.class_id
       GROUP BY c.id
       ORDER BY c.id DESC
       LIMIT 5`
    );

    const formattedRecentClasses = recentClasses.map((c) => {
      const prefix = c.lecturer_title_prefix ? `${c.lecturer_title_prefix.trim()} ` : "";
      const suffix = c.lecturer_title_suffix ? `, ${c.lecturer_title_suffix.trim()}` : "";
      const lecturerFullName = `${prefix}${c.lecturer_name || ""}${suffix}`.trim() || c.lecturer_name || "";
      return {
        ...c,
        lecturerFullName,
      };
    });

    const prodiDistribution = await db.query(
      `SELECT prodi, COUNT(id) as count
       FROM students
       WHERE prodi IS NOT NULL AND TRIM(prodi) != ''
       GROUP BY prodi
       ORDER BY count DESC`
    );

    return {
      stats: {
        totalLecturers,
        activeLecturers,
        totalClasses,
        totalStudents,
        totalGrades,
      },
      prodiDistribution,
      recentLecturers,
      recentClasses: formattedRecentClasses,
    };
  }
}

export const adminRepository = new AdminRepository();
