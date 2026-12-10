import { db } from "../db.js";

export interface ClassRecord {
  id: number;
  lecturer_id: number;
  code: string;
  title: string;
  sks: number;
  prodi: string;
  semester: number;
  academic_year: string;
  capacity: number;
  schedule: string;
  room: string;
  weight_tugas?: number;
  weight_uts?: number;
  weight_uas?: number;
  created_at: string;
}

export class ClassRepository {
  async findAllByLecturerId(lecturerId: number): Promise<any[]> {
    return db.query(
      `SELECT c.id, c.code, c.title, c.sks, c.prodi, c.semester, c.academic_year, c.capacity, c.schedule, c.room,
              c.weight_tugas, c.weight_uts, c.weight_uas,
              COUNT(ce.id) as enrolled_count
       FROM classes c
       LEFT JOIN class_enrollments ce ON c.id = ce.class_id
       WHERE c.lecturer_id = ?
       GROUP BY c.id
       ORDER BY c.id DESC`,
      [lecturerId]
    );
  }

  async findByIdAndLecturerId(classId: number, lecturerId: number): Promise<ClassRecord | null> {
    const row = await db.queryOne<ClassRecord>(
      `SELECT id, lecturer_id, code, title, sks, prodi, semester, academic_year, capacity, schedule, room,
              weight_tugas, weight_uts, weight_uas, created_at
       FROM classes
       WHERE id = ? AND lecturer_id = ?`,
      [classId, lecturerId]
    );
    return row || null;
  }

  async findById(classId: number): Promise<ClassRecord | null> {
    const row = await db.queryOne<ClassRecord>(
      `SELECT id, lecturer_id, code, title, sks, prodi, semester, academic_year, capacity, schedule, room,
              weight_tugas, weight_uts, weight_uas, created_at
       FROM classes
       WHERE id = ?`,
      [classId]
    );
    return row || null;
  }

  async findAllWithLecturer(search?: string, lecturerId?: number): Promise<any[]> {
    let query = `
      SELECT c.id, c.code, c.title, c.sks, c.prodi, c.semester, c.academic_year, c.capacity, c.schedule, c.room,
             c.lecturer_id,
             l.name as lecturer_name, l.nidn as lecturer_nidn,
             l.title_prefix as lecturer_title_prefix, l.title_suffix as lecturer_title_suffix,
             COUNT(ce.id) as enrolled_count
      FROM classes c
      JOIN lecturers l ON c.lecturer_id = l.id
      LEFT JOIN class_enrollments ce ON c.id = ce.class_id
    `;
    const params: any[] = [];
    const whereClauses: string[] = [];

    if (lecturerId !== undefined) {
      whereClauses.push(`c.lecturer_id = ?`);
      params.push(lecturerId);
    }

    if (search && search.trim()) {
      whereClauses.push(`(c.title LIKE ? OR c.code LIKE ? OR l.name LIKE ? OR l.nidn LIKE ?)`);
      const term = `%${search.trim()}%`;
      params.push(term, term, term, term);
    }

    if (whereClauses.length > 0) {
      query += ` WHERE ${whereClauses.join(" AND ")} `;
    }

    query += ` GROUP BY c.id ORDER BY c.id DESC `;
    const rows = await db.query<any>(query, params);
    return rows.map((r) => {
      const prefix = r.lecturer_title_prefix ? `${r.lecturer_title_prefix.trim()} ` : "";
      const suffix = r.lecturer_title_suffix ? `, ${r.lecturer_title_suffix.trim()}` : "";
      const lecturerFullName = `${prefix}${r.lecturer_name || ""}${suffix}`.trim() || r.lecturer_name || "";
      return {
        ...r,
        lecturerFullName,
      };
    });
  }

  async create(data: {
    lecturerId: number;
    code: string;
    title: string;
    sks: number;
    prodi: string;
    semester: number;
    academicYear?: string;
    capacity: number;
    schedule: string;
    room: string;
  }): Promise<number> {
    const result = await db.execute(
      `INSERT INTO classes (lecturer_id, code, title, sks, prodi, semester, academic_year, capacity, schedule, room)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.lecturerId,
        data.code.trim(),
        data.title.trim(),
        data.sks,
        data.prodi.trim(),
        data.semester,
        data.academicYear ? data.academicYear.trim() : "2024/2025 Ganjil",
        data.capacity,
        data.schedule.trim(),
        data.room.trim(),
      ]
    );
    return Number(result.insertId);
  }

  async update(
    classId: number,
    lecturerId: number,
    data: {
      code?: string;
      title?: string;
      sks?: number;
      prodi?: string;
      semester?: number;
      capacity?: number;
      schedule?: string;
      room?: string;
    }
  ): Promise<void> {
    await db.execute(
      `UPDATE classes
       SET code = COALESCE(?, code),
           title = COALESCE(?, title),
           sks = COALESCE(?, sks),
           prodi = COALESCE(?, prodi),
           semester = COALESCE(?, semester),
           capacity = COALESCE(?, capacity),
           schedule = COALESCE(?, schedule),
           room = COALESCE(?, room)
       WHERE id = ? AND lecturer_id = ?`,
      [
        data.code?.trim() || null,
        data.title?.trim() || null,
        data.sks !== undefined ? data.sks : null,
        data.prodi?.trim() || null,
        data.semester !== undefined ? data.semester : null,
        data.capacity !== undefined ? data.capacity : null,
        data.schedule?.trim() || null,
        data.room?.trim() || null,
        classId,
        lecturerId,
      ]
    );
  }

  async adminUpdate(
    classId: number,
    data: {
      lecturerId?: number;
      code?: string;
      title?: string;
      sks?: number;
      prodi?: string;
      semester?: number;
      academicYear?: string;
      capacity?: number;
      schedule?: string;
      room?: string;
    }
  ): Promise<void> {
    await db.execute(
      `UPDATE classes
       SET lecturer_id = COALESCE(?, lecturer_id),
           code = COALESCE(?, code),
           title = COALESCE(?, title),
           sks = COALESCE(?, sks),
           prodi = COALESCE(?, prodi),
           semester = COALESCE(?, semester),
           academic_year = COALESCE(?, academic_year),
           capacity = COALESCE(?, capacity),
           schedule = COALESCE(?, schedule),
           room = COALESCE(?, room)
       WHERE id = ?`,
      [
        data.lecturerId !== undefined ? data.lecturerId : null,
        data.code?.trim() || null,
        data.title?.trim() || null,
        data.sks !== undefined ? data.sks : null,
        data.prodi?.trim() || null,
        data.semester !== undefined ? data.semester : null,
        data.academicYear?.trim() || null,
        data.capacity !== undefined ? data.capacity : null,
        data.schedule?.trim() || null,
        data.room?.trim() || null,
        classId,
      ]
    );
  }

  async updateWeights(classId: number, weights: { tugas: number; uts: number; uas: number }): Promise<void> {
    await db.execute(
      `UPDATE classes
       SET weight_tugas = ?,
           weight_uts = ?,
           weight_uas = ?
       WHERE id = ?`,
      [weights.tugas, weights.uts, weights.uas, classId]
    );
  }

  async delete(classId: number, lecturerId: number): Promise<void> {
    await db.execute("DELETE FROM classes WHERE id = ? AND lecturer_id = ?", [classId, lecturerId]);
  }

  async adminDelete(classId: number): Promise<void> {
    await db.execute("DELETE FROM classes WHERE id = ?", [classId]);
  }

  async getClassAssignments(classId: number): Promise<any[]> {
    const enrolledRow = await db.queryOne<{ cnt: number }>(
      "SELECT COUNT(id) as cnt FROM class_enrollments WHERE class_id = ?",
      [classId]
    );
    const totalStudents = enrolledRow?.cnt || 0;

    const rows = await db.query<any>(
      `SELECT a.id, a.class_id, a.title, a.description, a.deadline, a.created_at,
              COUNT(sub.id) as submitted_count
       FROM assignments a
       LEFT JOIN assignment_submissions sub ON a.id = sub.assignment_id
       WHERE a.class_id = ?
       GROUP BY a.id
       ORDER BY a.deadline ASC, a.id DESC`,
      [classId]
    );

    return rows.map((row) => ({
      ...row,
      total_students: totalStudents,
    }));
  }

  async createAssignment(
    classId: number,
    data: { title: string; description?: string; deadline: string }
  ): Promise<any> {
    const info = await db.execute(
      `INSERT INTO assignments (class_id, title, description, deadline)
       VALUES (?, ?, ?, ?)`,
      [classId, data.title.trim(), (data.description || "").trim(), data.deadline.trim()]
    );
    const id = Number(info.insertId);
    return db.queryOne("SELECT id, class_id, title, description, deadline, created_at FROM assignments WHERE id = ?", [id]);
  }

  async findAssignmentByIdAndClassId(assignmentId: number, classId: number): Promise<any | null> {
    const row = await db.queryOne(
      "SELECT id, class_id, title, description, deadline, created_at FROM assignments WHERE id = ? AND class_id = ?",
      [assignmentId, classId]
    );
    return row || null;
  }

  async getAssignmentSubmissions(classId: number, assignmentId: number): Promise<any[]> {
    return db.query(
      `SELECT
         s.id as student_id,
         s.nim,
         s.name,
         s.email,
         s.prodi,
         sub.id as submission_id,
         sub.file_url,
         sub.notes,
         sub.submitted_at,
         sub.score,
         CASE
           WHEN sub.id IS NOT NULL THEN sub.status
           WHEN a.deadline < NOW() THEN 'Terlewat'
           ELSE 'Belum Mengumpulkan'
         END as submission_status
       FROM class_enrollments ce
       JOIN students s ON ce.student_id = s.id
       JOIN assignments a ON a.id = ? AND a.class_id = ce.class_id
       LEFT JOIN assignment_submissions sub ON sub.assignment_id = a.id AND sub.student_id = s.id
       WHERE ce.class_id = ?
       ORDER BY s.nim ASC`,
      [assignmentId, classId]
    );
  }
}

export const classRepository = new ClassRepository();
