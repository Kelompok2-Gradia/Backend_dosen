import { db } from "../db.js";

export interface GradeRecord {
  id: number;
  enrollment_id: number;
  tugas: number | null;
  uts: number | null;
  uas: number | null;
  final_score: number | null;
  letter_grade: string | null;
  status: string;
  ai_feedback: string | null;
  updated_at: string;
}

export interface QuestionGradeItem {
  id?: number;
  enrollment_id: number;
  component: "tugas" | "uts" | "uas";
  question_number: number;
  question_title: string;
  score: number;
  max_score: number;
  comment: string;
}

export type QuestionItemsByComponent = {
  tugas: QuestionGradeItem[];
  uts: QuestionGradeItem[];
  uas: QuestionGradeItem[];
};

export class GradeRepository {
  getQuestionItemsByClassId(classId: number): Map<number, QuestionItemsByComponent> {
    const stmt = db.prepare(`
      SELECT gqi.id, gqi.enrollment_id, gqi.component, gqi.question_number,
             gqi.question_title, gqi.score, gqi.max_score, gqi.comment
      FROM grade_question_items gqi
      JOIN class_enrollments ce ON gqi.enrollment_id = ce.id
      WHERE ce.class_id = ?
      ORDER BY gqi.question_number ASC
    `);
    const rows = stmt.all(classId) as QuestionGradeItem[];
    const map = new Map<number, QuestionItemsByComponent>();
    for (const row of rows) {
      if (!map.has(row.enrollment_id)) {
        map.set(row.enrollment_id, { tugas: [], uts: [], uas: [] });
      }
      map.get(row.enrollment_id)![row.component].push(row);
    }
    return map;
  }

  replaceQuestionItems(
    enrollmentId: number,
    component: "tugas" | "uts" | "uas",
    items: Array<{
      question_number: number;
      question_title: string;
      score: number;
      max_score: number;
      comment?: string;
    }>
  ): void {
    const deleteStmt = db.prepare(
      "DELETE FROM grade_question_items WHERE enrollment_id = ? AND component = ?"
    );
    const insertStmt = db.prepare(`
      INSERT INTO grade_question_items
        (enrollment_id, component, question_number, question_title, score, max_score, comment, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
    `);

    db.exec("BEGIN;");
    try {
      deleteStmt.run(enrollmentId, component);
      for (const item of items) {
        insertStmt.run(
          enrollmentId,
          component,
          item.question_number,
          item.question_title,
          item.score,
          item.max_score,
          item.comment ?? ""
        );
      }
      db.exec("COMMIT;");
    } catch (err) {
      db.exec("ROLLBACK;");
      throw err;
    }
  }

  findByClassId(classId: number): any[] {
    const stmt = db.prepare(`
      SELECT ce.id as enrollment_id, s.id as student_id, s.nim, s.name, s.prodi,
             g.id as grade_id, g.tugas, g.uts, g.uas, g.final_score, g.letter_grade, g.status, g.ai_feedback
      FROM class_enrollments ce
      JOIN students s ON ce.student_id = s.id
      LEFT JOIN grades g ON ce.id = g.enrollment_id
      WHERE ce.class_id = ?
      ORDER BY s.nim ASC
    `);
    const rows = stmt.all(classId) as any[];
    const qMap = this.getQuestionItemsByClassId(classId);
    return rows.map((row) => ({
      ...row,
      question_items: qMap.get(row.enrollment_id) ?? { tugas: [], uts: [], uas: [] },
    }));
  }

  findByEnrollmentId(enrollmentId: number): GradeRecord | null {
    const stmt = db.prepare(`
      SELECT id, enrollment_id, tugas, uts, uas, final_score, letter_grade, status, ai_feedback, updated_at
      FROM grades
      WHERE enrollment_id = ?
    `);
    const row = stmt.get(enrollmentId) as GradeRecord | undefined;
    return row || null;
  }

  initEmptyGrade(enrollmentId: number): void {
    db.prepare(`
      INSERT OR IGNORE INTO grades (enrollment_id, status)
      VALUES (?, 'Belum lengkap')
    `).run(enrollmentId);
  }

  upsert(data: {
    enrollmentId: number;
    tugas: number | null;
    uts: number | null;
    uas: number | null;
    finalScore: number | null;
    letterGrade: string | null;
    status: string;
    aiFeedback?: string | null;
  }): void {
    const stmt = db.prepare(`
      INSERT INTO grades (enrollment_id, tugas, uts, uas, final_score, letter_grade, status, ai_feedback, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(enrollment_id) DO UPDATE SET
        tugas = excluded.tugas,
        uts = excluded.uts,
        uas = excluded.uas,
        final_score = excluded.final_score,
        letter_grade = excluded.letter_grade,
        status = excluded.status,
        ai_feedback = COALESCE(excluded.ai_feedback, grades.ai_feedback),
        updated_at = CURRENT_TIMESTAMP
    `);
    stmt.run(
      data.enrollmentId,
      data.tugas,
      data.uts,
      data.uas,
      data.finalScore,
      data.letterGrade,
      data.status,
      data.aiFeedback || null
    );
  }

  batchUpsert(items: Array<{
    enrollmentId: number;
    tugas: number | null;
    uts: number | null;
    uas: number | null;
    finalScore: number | null;
    letterGrade: string | null;
    status: string;
    aiFeedback?: string | null;
  }>): void {
    const stmt = db.prepare(`
      INSERT INTO grades (enrollment_id, tugas, uts, uas, final_score, letter_grade, status, ai_feedback, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(enrollment_id) DO UPDATE SET
        tugas = excluded.tugas,
        uts = excluded.uts,
        uas = excluded.uas,
        final_score = excluded.final_score,
        letter_grade = excluded.letter_grade,
        status = excluded.status,
        ai_feedback = COALESCE(excluded.ai_feedback, grades.ai_feedback),
        updated_at = CURRENT_TIMESTAMP
    `);

    db.exec("BEGIN;");
    try {
      for (const item of items) {
        stmt.run(
          item.enrollmentId,
          item.tugas,
          item.uts,
          item.uas,
          item.finalScore,
          item.letterGrade,
          item.status,
          item.aiFeedback || null
        );
      }
      db.exec("COMMIT;");
    } catch (err) {
      db.exec("ROLLBACK;");
      throw err;
    }
  }

  getDashboardGradeStats(lecturerId: number): any[] {
    const stmt = db.prepare(`
      SELECT g.id, g.tugas, g.uts, g.uas, g.final_score, g.letter_grade, g.status
      FROM grades g
      JOIN class_enrollments ce ON g.enrollment_id = ce.id
      JOIN classes c ON ce.class_id = c.id
      WHERE c.lecturer_id = ?
    `);
    return stmt.all(lecturerId);
  }

  getAppealsByClassId(classId: number): any[] {
    const stmt = db.prepare(`
      SELECT gr.id,
             gr.student_id,
             gr.class_id,
             gr.component,
             gr.component AS question_title,
             gr.current_score,
             gr.reason,
             gr.reason AS comment,
             gr.status,
             gr.lecturer_response,
             gr.created_at,
             gr.created_at AS updated_at,
             s.name AS student_name,
             s.nim AS student_nim,
             c.code AS class_code,
             c.title AS class_title
      FROM grade_reviews gr
      JOIN students s ON gr.student_id = s.id
      JOIN classes c ON gr.class_id = c.id
      WHERE gr.class_id = ?
      ORDER BY gr.created_at DESC
    `);
    return stmt.all(classId);
  }

  updateAppealStatus(appealId: number, status: string, response?: string): any {
    db.prepare(`
      UPDATE grade_reviews
      SET status = ?, lecturer_response = COALESCE(?, lecturer_response)
      WHERE id = ?
    `).run(status, response !== undefined ? response : null, appealId);
    return db.prepare("SELECT * FROM grade_reviews WHERE id = ?").get(appealId);
  }
}

export const gradeRepository = new GradeRepository();

