import { db } from "../db.js";
import { isSameProdi } from "../utils/prodi.js";

export interface StudentRecord {
  id: number;
  nim: string;
  name: string;
  email: string;
  password_hash?: string;
  prodi: string;
  status: string;
}

export class StudentRepository {
  async findByNim(nim: string): Promise<StudentRecord | null> {
    const row = await db.queryOne<StudentRecord>(
      `SELECT id, nim, name, email, password_hash, prodi, status
       FROM students
       WHERE nim = ?`,
      [nim.trim()]
    );
    return row || null;
  }

  async findByNimOrEmail(identifier: string): Promise<(StudentRecord & { password_hash: string }) | null> {
    const row = await db.queryOne<StudentRecord & { password_hash: string }>(
      `SELECT id, nim, name, email, password_hash, prodi, status
       FROM students
       WHERE nim = ? OR email = ?`,
      [identifier.trim(), identifier.trim()]
    );
    return row || null;
  }

  async findById(id: number): Promise<StudentRecord | null> {
    const row = await db.queryOne<StudentRecord>(
      `SELECT id, nim, name, email, password_hash, prodi, status
       FROM students
       WHERE id = ?`,
      [id]
    );
    return row || null;
  }

  async findAll(search?: string, prodi?: string): Promise<any[]> {
    let query = `
      SELECT s.id, s.nim, s.name, s.email, s.prodi, s.status
      FROM students s
    `;
    const conditions: string[] = [];
    const params: any[] = [];

    if (search && search.trim()) {
      conditions.push(`(s.name LIKE ? OR s.nim LIKE ? OR s.email LIKE ?)`);
      const term = `%${search.trim()}%`;
      params.push(term, term, term);
    }

    if (prodi && prodi.trim() && prodi !== "all") {
      conditions.push(`s.prodi = ?`);
      params.push(prodi.trim());
    }

    if (conditions.length > 0) {
      query += ` WHERE ` + conditions.join(" AND ");
    }

    query += ` ORDER BY s.nim ASC `;
    const students = await db.query<any>(query, params);

    const enrollments = await db.query<{ student_id: number; class_prodi: string }>(
      `SELECT ce.student_id, c.prodi as class_prodi
       FROM class_enrollments ce
       JOIN classes c ON ce.class_id = c.id
       JOIN lecturers l ON c.lecturer_id = l.id`
    );

    const countByStudent = new Map<number, number>();
    const stuProdiMap = new Map<number, string>(students.map((s) => [s.id, s.prodi]));
    for (const enr of enrollments) {
      const stuProdi = stuProdiMap.get(enr.student_id);
      if (stuProdi && isSameProdi(enr.class_prodi, stuProdi)) {
        countByStudent.set(enr.student_id, (countByStudent.get(enr.student_id) || 0) + 1);
      }
    }

    return students.map((s) => {
      const count = countByStudent.get(s.id) || 0;
      return {
        ...s,
        class_count: count,
        enrolled_classes_count: count,
      };
    });
  }

  async create(data: {
    nim: string;
    name: string;
    email: string;
    passwordHash?: string;
    prodi: string;
    status?: string;
  }): Promise<number> {
    const result = await db.execute(
      `INSERT INTO students (nim, name, email, password_hash, prodi, status)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        data.nim.trim(),
        data.name.trim(),
        data.email.trim(),
        data.passwordHash || "",
        data.prodi.trim(),
        data.status || "Aktif",
      ]
    );
    return Number(result.insertId);
  }

  async upsert(data: {
    nim: string;
    name: string;
    email: string;
    passwordHash?: string;
    prodi: string;
    status?: string;
  }): Promise<number> {
    const existing = await this.findByNim(data.nim);
    if (existing) {
      await db.execute(
        `UPDATE students
         SET name = COALESCE(?, name),
             email = COALESCE(?, email),
             password_hash = COALESCE(?, password_hash),
             prodi = COALESCE(?, prodi),
             status = COALESCE(?, status)
         WHERE id = ?`,
        [
          data.name?.trim() || null,
          data.email?.trim() || null,
          data.passwordHash || null,
          data.prodi?.trim() || null,
          data.status || null,
          existing.id,
        ]
      );
      return existing.id;
    }
    return this.create(data);
  }

  async update(
    id: number,
    data: {
      name?: string;
      email?: string;
      passwordHash?: string;
      prodi?: string;
      status?: string;
    }
  ): Promise<void> {
    await db.execute(
      `UPDATE students
       SET name = COALESCE(?, name),
           email = COALESCE(?, email),
           password_hash = COALESCE(?, password_hash),
           prodi = COALESCE(?, prodi),
           status = COALESCE(?, status)
       WHERE id = ?`,
      [
        data.name?.trim() || null,
        data.email?.trim() || null,
        data.passwordHash || null,
        data.prodi?.trim() || null,
        data.status || null,
        id,
      ]
    );
  }

  async delete(id: number): Promise<void> {
    await db.execute("DELETE FROM students WHERE id = ?", [id]);
  }

  async findEnrolledByClassId(classId: number): Promise<any[]> {
    return db.query(
      `SELECT s.id, s.nim, s.name, s.email, s.prodi, s.status, ce.id as enrollment_id,
              g.tugas, g.uts, g.uas, g.final_score, g.letter_grade, g.status as grade_status, g.ai_feedback
       FROM class_enrollments ce
       JOIN students s ON ce.student_id = s.id
       LEFT JOIN grades g ON ce.id = g.enrollment_id
       WHERE ce.class_id = ?
       ORDER BY s.nim ASC`,
      [classId]
    );
  }

  async findEnrollment(classId: number, studentId: number): Promise<{ id: number } | null> {
    const row = await db.queryOne<{ id: number }>(
      "SELECT id FROM class_enrollments WHERE class_id = ? AND student_id = ?",
      [classId, studentId]
    );
    return row || null;
  }

  async enrollStudent(classId: number, studentId: number): Promise<number> {
    const result = await db.execute(
      "INSERT INTO class_enrollments (class_id, student_id) VALUES (?, ?)",
      [classId, studentId]
    );
    return Number(result.insertId);
  }

  async unenrollStudent(classId: number, studentId: number): Promise<void> {
    await db.execute(
      "DELETE FROM class_enrollments WHERE class_id = ? AND student_id = ?",
      [classId, studentId]
    );
  }

  async getStudentCoursesWithGrades(studentId: number): Promise<any[]> {
    const rows = await db.query<any>(
      `SELECT ce.id as enrollment_id, c.id as class_id, c.code, c.title, c.sks, c.prodi, c.semester, c.academic_year,
              c.schedule, c.room, l.name as lecturer_name, s.prodi as student_prodi,
              g.id as grade_id, g.tugas, g.uts, g.uas, g.final_score, g.letter_grade, g.status as grade_status, g.ai_feedback
       FROM class_enrollments ce
       JOIN students s ON ce.student_id = s.id
       JOIN classes c ON ce.class_id = c.id
       JOIN lecturers l ON c.lecturer_id = l.id
       LEFT JOIN grades g ON ce.id = g.enrollment_id
       WHERE ce.student_id = ?
       ORDER BY c.semester ASC, c.code ASC`,
      [studentId]
    );
    const questionRows = await db.query<any>(
      `SELECT gqi.id, gqi.enrollment_id, gqi.component, gqi.question_number,
              gqi.question_title, gqi.score, gqi.max_score, gqi.comment
       FROM grade_question_items gqi
       JOIN class_enrollments ce ON gqi.enrollment_id = ce.id
       WHERE ce.student_id = ?
       ORDER BY gqi.question_number ASC`,
      [studentId]
    );

    const qMap = new Map<number, { tugas: any[]; uts: any[]; uas: any[] }>();
    for (const q of questionRows) {
      if (!qMap.has(q.enrollment_id)) {
        qMap.set(q.enrollment_id, { tugas: [], uts: [], uas: [] });
      }
      const bucket = qMap.get(q.enrollment_id)!;
      if (q.component === "tugas" || q.component === "uts" || q.component === "uas") {
        const comp = q.component as "tugas" | "uts" | "uas";
        bucket[comp].push(q);
      }
    }

    return rows
      .filter((r) => isSameProdi(r.prodi, r.student_prodi))
      .map(({ student_prodi: _studentProdi, ...course }) => ({
        ...course,
        question_items: qMap.get(course.enrollment_id) ?? { tugas: [], uts: [], uas: [] },
      }));
  }

  async getStudentDashboardStats(studentId: number) {
    const courses = await this.getStudentCoursesWithGrades(studentId);
    let totalSks = 0;
    let totalQualityPoints = 0;
    let gradedSks = 0;

    const gradePoints: Record<string, number> = {
      "A": 4.0,
      "A-": 3.7,
      "B+": 3.3,
      "B": 3.0,
      "B-": 2.7,
      "C+": 2.3,
      "C": 2.0,
      "D": 1.0,
      "E": 0.0,
    };

    for (const c of courses) {
      const sks = Number(c.sks) || 3;
      totalSks += sks;
      if (c.letter_grade && gradePoints[c.letter_grade] !== undefined) {
        totalQualityPoints += gradePoints[c.letter_grade] * sks;
        gradedSks += sks;
      }
    }

    const ipk = gradedSks > 0 ? Math.round((totalQualityPoints / gradedSks) * 100) / 100 : 3.75;

    const attRow = await db.queryOne<any>(
      `SELECT COUNT(id) as total,
              SUM(CASE WHEN status = 'hadir' THEN 1 ELSE 0 END) as hadir
       FROM attendances
       WHERE student_id = ?`,
      [studentId]
    );

    const attendancePercentage =
      attRow && attRow.total > 0 ? Math.round((Number(attRow.hadir) / Number(attRow.total)) * 100) : 92;

    const taskRows = await db.queryOne<any>(
      `SELECT
         SUM(CASE WHEN sub.id IS NOT NULL THEN 1 ELSE 0 END) as submitted,
         SUM(CASE WHEN sub.id IS NULL AND a.deadline < NOW() THEN 1 ELSE 0 END) as overdue,
         SUM(CASE WHEN sub.id IS NULL AND a.deadline >= NOW() THEN 1 ELSE 0 END) as upcoming
       FROM assignments a
       JOIN class_enrollments ce ON a.class_id = ce.class_id AND ce.student_id = ?
       LEFT JOIN assignment_submissions sub ON a.id = sub.assignment_id AND sub.student_id = ?`,
      [studentId, studentId]
    );

    const taskStats = {
      terlewat: Number(taskRows?.overdue || 0),
      mendatang: Number(taskRows?.upcoming || 0),
      terkumpul: Number(taskRows?.submitted || 0),
    };

    return {
      totalCourses: courses.length,
      totalSks,
      ipk,
      attendancePercentage,
      taskStats,
      academicYear: "2024/2025 Ganjil",
      semester: courses.length > 0 ? courses[0].semester : 3,
    };
  }

  async getStudentAiFeedback(studentId: number): Promise<any[]> {
    return db.query(
      `SELECT c.id as class_id, c.code, c.title, c.sks, l.name as lecturer_name,
              g.final_score, g.letter_grade, g.status as grade_status, g.ai_feedback, g.updated_at
       FROM class_enrollments ce
       JOIN classes c ON ce.class_id = c.id
       JOIN lecturers l ON c.lecturer_id = l.id
       JOIN grades g ON ce.id = g.enrollment_id
       WHERE ce.student_id = ? AND g.ai_feedback IS NOT NULL AND g.ai_feedback != ''
       ORDER BY g.updated_at DESC`,
      [studentId]
    );
  }

  // -------------------------------------------------------------
  // FITUR MOBILE 1: PRESENSI & KEHADIRAN (ATTENDANCES)
  // -------------------------------------------------------------
  private async closeExpiredAttendanceSessions(): Promise<void> {
    try {
      await db.execute(
        `UPDATE attendance_sessions
         SET is_open = 0, closed_at = COALESCE(closed_at, expires_at, CURRENT_TIMESTAMP)
         WHERE is_open = 1
           AND expires_at IS NOT NULL
           AND expires_at <= NOW()`
      );
    } catch {
      // Abaikan jika kolom belum siap
    }
  }

  async getStudentAttendances(studentId: number) {
    await this.closeExpiredAttendanceSessions();

    const courses = await db.query<any>(
      `SELECT c.id as class_id, c.code, c.title, c.schedule, c.room
       FROM class_enrollments ce
       JOIN classes c ON ce.class_id = c.id
       WHERE ce.student_id = ?
       ORDER BY c.title ASC`,
      [studentId]
    );

    const perCourse = [];
    for (const c of courses) {
      const stats = await db.queryOne<any>(
        `SELECT
           COUNT(id) as total,
           SUM(CASE WHEN status = 'hadir' THEN 1 ELSE 0 END) as hadir,
           SUM(CASE WHEN status = 'izin' THEN 1 ELSE 0 END) as izin,
           SUM(CASE WHEN status = 'sakit' THEN 1 ELSE 0 END) as sakit,
           SUM(CASE WHEN status = 'alpa' THEN 1 ELSE 0 END) as alpa
         FROM attendances
         WHERE student_id = ? AND class_id = ?`,
        [studentId, c.class_id]
      );

      const total = Number(stats?.total || 0);
      const hadir = Number(stats?.hadir || 0);
      const izin = Number(stats?.izin || 0);
      const sakit = Number(stats?.sakit || 0);
      const alpa = Number(stats?.alpa || 0);
      const persen = total > 0 ? Math.round((hadir / total) * 100) : 100;

      const openSession = await db.queryOne<any>(
        `SELECT id, pertemuan, opened_at, duration_minutes, expires_at
         FROM attendance_sessions
         WHERE class_id = ? AND is_open = 1
         ORDER BY pertemuan DESC LIMIT 1`,
        [c.class_id]
      );

      perCourse.push({
        class_id: c.class_id,
        nama: c.title,
        code: c.code,
        schedule: c.schedule,
        room: c.room,
        total,
        hadir,
        izin,
        sakit,
        alpa,
        persen,
        keterangan: `${hadir} dari ${total} pertemuan dihadiri`,
        dibuka: !!openSession,
        active_pertemuan: openSession ? openSession.pertemuan : null,
        duration_minutes: openSession?.duration_minutes ?? null,
        expires_at: openSession?.expires_at ?? null,
      });
    }

    const totalPertemuan = perCourse.reduce((acc, curr) => acc + curr.total, 0);
    const totalHadir = perCourse.reduce((acc, curr) => acc + curr.hadir, 0);
    const totalIzin = perCourse.reduce((acc, curr) => acc + curr.izin, 0);
    const totalSakit = perCourse.reduce((acc, curr) => acc + curr.sakit, 0);
    const totalAlpa = perCourse.reduce((acc, curr) => acc + curr.alpa, 0);
    const overallPercentage = totalPertemuan > 0 ? Math.round((totalHadir / totalPertemuan) * 100) : 100;

    const activeCourse = perCourse.find((c) => c.dibuka) || null;
    let activeSession = null;
    if (activeCourse) {
      const todayAttendance = activeCourse.active_pertemuan
        ? await db.queryOne<any>(
            `SELECT status, notes, date, audit_dosen, alasan_koreksi FROM attendances
             WHERE student_id = ? AND class_id = ? AND pertemuan = ?
             ORDER BY id DESC LIMIT 1`,
            [studentId, activeCourse.class_id, activeCourse.active_pertemuan]
          )
        : await db.queryOne<any>(
            `SELECT status, notes, date, audit_dosen, alasan_koreksi FROM attendances
             WHERE student_id = ? AND class_id = ? AND date = CURDATE()
             ORDER BY id DESC LIMIT 1`,
            [studentId, activeCourse.class_id]
          );

      const batasText = activeCourse.expires_at
        ? `Ditutup ${new Date(activeCourse.expires_at).toLocaleTimeString("id-ID", {
            hour: "2-digit",
            minute: "2-digit",
          })} WIB`
        : "Sesi Aktif";

      activeSession = {
        class_id: activeCourse.class_id,
        nama: activeCourse.nama,
        code: activeCourse.code,
        schedule: activeCourse.schedule,
        room: activeCourse.room,
        pertemuan: activeCourse.active_pertemuan || 1,
        batas: batasText,
        duration_minutes: activeCourse.duration_minutes ?? null,
        expires_at: activeCourse.expires_at ?? null,
        sudahAbsen: !!todayAttendance,
        status: todayAttendance ? todayAttendance.status : null,
        notes: todayAttendance ? todayAttendance.notes : null,
        audit_dosen: todayAttendance ? Boolean(todayAttendance.audit_dosen) : false,
        alasan_koreksi: todayAttendance ? todayAttendance.alasan_koreksi : null,
      };
    }

    return {
      overallPercentage,
      totalPertemuan,
      totalHadir,
      totalIzin,
      totalSakit,
      totalAlpa,
      activeSession,
      courses: perCourse,
    };
  }

  async checkInAttendance(studentId: number, classId: number, type: "Luring" | "Daring" = "Luring") {
    await this.closeExpiredAttendanceSessions();

    const openSession = await db.queryOne<{ pertemuan: number }>(
      `SELECT pertemuan FROM attendance_sessions
       WHERE class_id = ? AND is_open = 1
       ORDER BY pertemuan DESC LIMIT 1`,
      [classId]
    );

    const targetPertemuan = openSession?.pertemuan;

    const existing = targetPertemuan
      ? await db.queryOne<any>(
          `SELECT id, pertemuan FROM attendances
           WHERE class_id = ? AND student_id = ? AND pertemuan = ?`,
          [classId, studentId, targetPertemuan]
        )
      : await db.queryOne<any>(
          `SELECT id, pertemuan FROM attendances
           WHERE class_id = ? AND student_id = ? AND date = CURDATE()`,
          [classId, studentId]
        );

    if (existing) {
      await db.execute(
        `UPDATE attendances
         SET status = 'hadir', notes = ?, updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [`Hadir · ${type}`, existing.id]
      );

      return {
        id: existing.id,
        class_id: classId,
        pertemuan: existing.pertemuan,
        status: "hadir",
        notes: `Hadir · ${type}`,
      };
    }

    const nextRow = await db.queryOne<any>(
      `SELECT COALESCE(MAX(pertemuan), 0) + 1 as next_p
       FROM attendances
       WHERE class_id = ? AND student_id = ?`,
      [classId, studentId]
    );

    const pertemuan = targetPertemuan || nextRow?.next_p || 1;

    const info = await db.execute(
      `INSERT INTO attendances (class_id, student_id, pertemuan, status, notes, date)
       VALUES (?, ?, ?, 'hadir', ?, CURDATE())`,
      [classId, studentId, pertemuan, `Hadir · ${type}`]
    );

    return {
      id: Number(info.insertId),
      class_id: classId,
      pertemuan,
      status: "hadir",
      notes: `Hadir · ${type}`,
    };
  }

  async applyLeave(
    studentId: number,
    classId: number,
    status: "izin" | "sakit",
    reason: string,
    attachmentUrl?: string
  ) {
    await this.closeExpiredAttendanceSessions();

    const openSession = await db.queryOne<{ pertemuan: number }>(
      `SELECT pertemuan FROM attendance_sessions
       WHERE class_id = ? AND is_open = 1
       ORDER BY pertemuan DESC LIMIT 1`,
      [classId]
    );

    const targetPertemuan = openSession?.pertemuan;

    const existing = targetPertemuan
      ? await db.queryOne<any>(
          `SELECT id, pertemuan FROM attendances
           WHERE class_id = ? AND student_id = ? AND pertemuan = ?`,
          [classId, studentId, targetPertemuan]
        )
      : await db.queryOne<any>(
          `SELECT id, pertemuan FROM attendances
           WHERE class_id = ? AND student_id = ? AND date = CURDATE()`,
          [classId, studentId]
        );

    if (existing) {
      await db.execute(
        `UPDATE attendances
         SET status = ?, notes = ?, attachment_url = ?, updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [status, reason.trim(), attachmentUrl?.trim() || "", existing.id]
      );

      return {
        id: existing.id,
        class_id: classId,
        pertemuan: existing.pertemuan,
        status,
        reason,
        attachmentUrl,
      };
    }

    const nextRow = await db.queryOne<any>(
      `SELECT COALESCE(MAX(pertemuan), 0) + 1 as next_p
       FROM attendances
       WHERE class_id = ? AND student_id = ?`,
      [classId, studentId]
    );

    const pertemuan = targetPertemuan || nextRow?.next_p || 1;

    const info = await db.execute(
      `INSERT INTO attendances (class_id, student_id, pertemuan, status, notes, attachment_url, date)
       VALUES (?, ?, ?, ?, ?, ?, CURDATE())`,
      [classId, studentId, pertemuan, status, reason.trim(), attachmentUrl?.trim() || ""]
    );

    return {
      id: Number(info.insertId),
      class_id: classId,
      pertemuan,
      status,
      reason,
      attachmentUrl,
    };
  }

  // -------------------------------------------------------------
  // FITUR MOBILE 2: TUGAS KULIAH (ASSIGNMENTS)
  // -------------------------------------------------------------
  async getStudentAssignments(studentId: number, filter?: string) {
    let items = await db.query<any>(
      `SELECT a.id, a.class_id, a.title, a.description, a.deadline,
              c.title as course, c.code as course_code,
              sub.id as submission_id, sub.file_url, sub.notes, sub.submitted_at, sub.score,
              CASE
                WHEN sub.id IS NOT NULL THEN 'Terkumpul'
                WHEN a.deadline < NOW() THEN 'Terlewat'
                ELSE 'To-Do'
              END as status
       FROM assignments a
       JOIN classes c ON a.class_id = c.id
       JOIN class_enrollments ce ON c.id = ce.class_id AND ce.student_id = ?
       LEFT JOIN assignment_submissions sub ON a.id = sub.assignment_id AND sub.student_id = ?
       ORDER BY a.deadline ASC`,
      [studentId, studentId]
    );

    const counts = {
      todo: items.filter((i) => i.status === "To-Do").length,
      terkumpul: items.filter((i) => i.status === "Terkumpul").length,
      terlewat: items.filter((i) => i.status === "Terlewat").length,
    };

    if (filter && ["To-Do", "Terkumpul", "Terlewat"].includes(filter)) {
      items = items.filter((i) => i.status === filter);
    }

    return {
      counts,
      assignments: items,
    };
  }

  async getAssignmentById(assignmentId: number): Promise<{ id: number; class_id: number; title: string } | null> {
    const row = await db.queryOne<{ id: number; class_id: number; title: string }>(
      "SELECT id, class_id, title FROM assignments WHERE id = ?",
      [assignmentId]
    );
    return row || null;
  }

  async submitAssignment(studentId: number, assignmentId: number, fileUrl?: string, notes?: string) {
    await db.execute(
      `INSERT INTO assignment_submissions (assignment_id, student_id, file_url, notes, status, submitted_at)
       VALUES (?, ?, ?, ?, 'Terkumpul', CURRENT_TIMESTAMP)
       ON DUPLICATE KEY UPDATE
         file_url = VALUES(file_url),
         notes = VALUES(notes),
         submitted_at = CURRENT_TIMESTAMP,
         status = 'Terkumpul'`,
      [assignmentId, studentId, fileUrl || "", notes || ""]
    );

    return { success: true, message: "Tugas berhasil dikumpulkan." };
  }

  // -------------------------------------------------------------
  // FITUR MOBILE 3: NOTIFIKASI MAHASISWA (NOTIFICATIONS)
  // -------------------------------------------------------------
  async getStudentNotifications(studentId: number, category?: string) {
    let query = `
      SELECT id, category, title, message, is_read, created_at
      FROM notifications
      WHERE student_id = ?
    `;
    const params: any[] = [studentId];

    if (category && category !== "all" && ["nilai", "pengumuman", "reminder", "sistem"].includes(category)) {
      query += ` AND category = ?`;
      params.push(category);
    }

    query += ` ORDER BY created_at DESC`;

    const notifications = await db.query<any>(query, params);
    const unreadCount =
      (
        await db.queryOne<{ count: number }>(
          "SELECT COUNT(id) as count FROM notifications WHERE student_id = ? AND is_read = 0",
          [studentId]
        )
      )?.count || 0;

    return {
      unreadCount,
      notifications,
    };
  }

  async markNotificationRead(studentId: number, notificationId: number) {
    await db.execute("UPDATE notifications SET is_read = 1 WHERE id = ? AND student_id = ?", [
      notificationId,
      studentId,
    ]);
    return { success: true };
  }

  async markAllNotificationsRead(studentId: number) {
    await db.execute("UPDATE notifications SET is_read = 1 WHERE student_id = ?", [studentId]);
    return { success: true };
  }

  // -------------------------------------------------------------
  // FITUR MOBILE 4: REVIEW / SANGGAHAN NILAI (GRADE REVIEWS)
  // -------------------------------------------------------------
  async getStudentGradeReviews(studentId: number) {
    return db.query(
      `SELECT gr.id, gr.class_id, gr.component, gr.current_score, gr.reason, gr.status, gr.lecturer_response, gr.created_at,
              c.title as class_title, c.code as class_code, l.name as lecturer_name
       FROM grade_reviews gr
       JOIN classes c ON gr.class_id = c.id
       JOIN lecturers l ON c.lecturer_id = l.id
       WHERE gr.student_id = ?
       ORDER BY gr.created_at DESC`,
      [studentId]
    );
  }

  async createGradeReview(
    studentId: number,
    data: { classId: number; component: string; currentScore: string; reason: string }
  ) {
    const info = await db.execute(
      `INSERT INTO grade_reviews (student_id, class_id, component, current_score, reason, status)
       VALUES (?, ?, ?, ?, ?, 'pending')`,
      [studentId, data.classId, data.component.trim(), data.currentScore.trim(), data.reason.trim()]
    );

    return {
      id: Number(info.insertId),
      class_id: data.classId,
      component: data.component,
      current_score: data.currentScore,
      status: "pending",
      message: "Permintaan koreksi nilai berhasil dikirim ke dosen pengampu.",
    };
  }
}

export const studentRepository = new StudentRepository();
