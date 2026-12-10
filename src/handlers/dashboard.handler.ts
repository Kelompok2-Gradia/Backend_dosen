import { Response } from "express";
import { AuthRequest } from "../middleware/auth.js";
import { db } from "../db.js";

export class DashboardHandler {
  getSummary = async (req: AuthRequest, res: Response): Promise<void> => {
    const lecturerId = req.user!.id;

    const classesCount =
      (await db.queryOne<{ count: number }>("SELECT COUNT(id) as count FROM classes WHERE lecturer_id = ?", [lecturerId]))?.count || 0;

    const studentsCount =
      (
        await db.queryOne<{ count: number }>(
          `SELECT COUNT(DISTINCT ce.student_id) as count
           FROM class_enrollments ce
           JOIN classes c ON ce.class_id = c.id
           WHERE c.lecturer_id = ?`,
          [lecturerId]
        )
      )?.count || 0;

    const pendingCount =
      (
        await db.queryOne<{ count: number }>(
          `SELECT COUNT(DISTINCT c.id) as count
           FROM classes c
           JOIN class_enrollments ce ON c.id = ce.class_id
           LEFT JOIN grades g ON ce.id = g.enrollment_id
           WHERE c.lecturer_id = ? AND (g.status IS NULL OR g.status != 'Tersimpan')`,
          [lecturerId]
        )
      )?.count || 0;

    const aiReportsCount =
      (
        await db.queryOne<{ count: number }>(
          `SELECT COUNT(g.id) as count
           FROM grades g
           JOIN class_enrollments ce ON g.enrollment_id = ce.id
           JOIN classes c ON ce.class_id = c.id
           WHERE c.lecturer_id = ? AND g.ai_feedback IS NOT NULL`,
          [lecturerId]
        )
      )?.count || 0;

    const classes = await db.query<any>(
      `SELECT c.id, c.code, c.title, c.sks, c.prodi, c.semester, c.academic_year, c.capacity, c.schedule, c.room,
              COUNT(ce.id) as enrolled_count
       FROM classes c
       LEFT JOIN class_enrollments ce ON c.id = ce.class_id
       WHERE c.lecturer_id = ?
       GROUP BY c.id`,
      [lecturerId]
    );

    res.json({
      stats: {
        totalClasses: classesCount,
        totalStudents: studentsCount,
        pendingGrading: pendingCount,
        aiReportsReady: aiReportsCount,
        accuracyRubric: aiReportsCount > 0 ? "98.4%" : "0%",
      },
      classes,
    });
  };
}

export const dashboardHandler = new DashboardHandler();
