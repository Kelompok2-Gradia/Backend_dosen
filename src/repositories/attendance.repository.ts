import { db } from "../db.js";

export interface LecturerScheduleItem {
  id: number;
  code: string;
  title: string;
  sks: number;
  prodi: string;
  semester: number;
  room: string;
  schedule: string;
  enrolled_count: number;
  is_session_open: boolean;
  active_pertemuan: number | null;
  present_count: number;
  duration_minutes: number | null;
  expires_at: string | null;
}

export class AttendanceRepository {
  /**
   * Tutup otomatis sesi presensi yang sudah melewati batas waktu expires_at.
   */
  async closeExpiredSessions(): Promise<void> {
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

  private resolveExpiresAt(durationMinutes?: number | null, expiresAt?: string | null): {
    durationMinutes: number | null;
    expiresAt: Date | null;
  } {
    if (expiresAt) {
      const parsed = new Date(expiresAt);
      if (!isNaN(parsed.getTime())) {
        const diffMins = Math.max(1, Math.round((parsed.getTime() - Date.now()) / 60000));
        return {
          durationMinutes: durationMinutes ?? diffMins,
          expiresAt: parsed,
        };
      }
    }
    if (durationMinutes && durationMinutes > 0) {
      return {
        durationMinutes,
        expiresAt: new Date(Date.now() + durationMinutes * 60000),
      };
    }
    return { durationMinutes: null, expiresAt: null };
  }

  async getLecturerSchedule(lecturerId: number): Promise<LecturerScheduleItem[]> {
    await this.closeExpiredSessions();

    const classes = await db.query<any>(
      `SELECT c.id, c.code, c.title, c.sks, c.prodi, c.semester, c.room, c.schedule,
              COUNT(ce.id) as enrolled_count
       FROM classes c
       LEFT JOIN class_enrollments ce ON c.id = ce.class_id
       WHERE c.lecturer_id = ?
       GROUP BY c.id
       ORDER BY c.id ASC`,
      [lecturerId]
    );

    const results: LecturerScheduleItem[] = [];
    for (const c of classes) {
      const openSession = await db.queryOne<{
        pertemuan: number;
        duration_minutes: number | null;
        expires_at: string | null;
      }>(
        `SELECT pertemuan, duration_minutes, expires_at
         FROM attendance_sessions
         WHERE class_id = ? AND is_open = 1
         ORDER BY pertemuan DESC LIMIT 1`,
        [c.id]
      );

      const activePertemuan = openSession ? openSession.pertemuan : null;

      let presentCount = 0;
      if (activePertemuan !== null) {
        const countRow = await db.queryOne<{ cnt: number }>(
          `SELECT COUNT(id) as cnt
           FROM attendances
           WHERE class_id = ? AND pertemuan = ? AND status = 'hadir'`,
          [c.id, activePertemuan]
        );
        presentCount = countRow?.cnt || 0;
      }

      results.push({
        id: c.id,
        code: c.code,
        title: c.title,
        sks: c.sks,
        prodi: c.prodi,
        semester: c.semester,
        room: c.room || "Ruang Teori",
        schedule: c.schedule || "",
        enrolled_count: c.enrolled_count || 0,
        is_session_open: !!openSession,
        active_pertemuan: activePertemuan,
        present_count: presentCount,
        duration_minutes: openSession?.duration_minutes ?? null,
        expires_at: openSession?.expires_at ?? null,
      });
    }
    return results;
  }

  async toggleSession(
    classId: number,
    pertemuan: number,
    isOpen: boolean,
    durationMinutes?: number | null,
    expiresAt?: string | null
  ): Promise<any> {
    await this.closeExpiredSessions();

    if (isOpen) {
      await db.execute(
        `UPDATE attendance_sessions
         SET is_open = 0, closed_at = CURRENT_TIMESTAMP
         WHERE class_id = ? AND pertemuan != ? AND is_open = 1`,
        [classId, pertemuan]
      );
    }

    const timing = isOpen
      ? this.resolveExpiresAt(durationMinutes, expiresAt)
      : { durationMinutes: null, expiresAt: null };

    const existing = await db.queryOne<{ id: number }>(
      `SELECT id FROM attendance_sessions
       WHERE class_id = ? AND pertemuan = ?`,
      [classId, pertemuan]
    );

    const now = new Date();
    if (existing) {
      if (isOpen) {
        await db.execute(
          `UPDATE attendance_sessions
           SET is_open = 1, opened_at = ?, closed_at = NULL, duration_minutes = ?, expires_at = ?, date = CURDATE()
           WHERE id = ?`,
          [now, timing.durationMinutes, timing.expiresAt, existing.id]
        );
      } else {
        await db.execute(
          `UPDATE attendance_sessions
           SET is_open = 0, closed_at = ?, expires_at = NULL
           WHERE id = ?`,
          [now, existing.id]
        );
      }
    } else {
      await db.execute(
        `INSERT INTO attendance_sessions (class_id, pertemuan, is_open, opened_at, closed_at, duration_minutes, expires_at, date)
         VALUES (?, ?, ?, ?, ?, ?, ?, CURDATE())`,
        [
          classId,
          pertemuan,
          isOpen ? 1 : 0,
          isOpen ? now : null,
          isOpen ? null : now,
          timing.durationMinutes,
          timing.expiresAt,
        ]
      );
    }

    return db.queryOne(
      `SELECT id, class_id, pertemuan, is_open, opened_at, closed_at, duration_minutes, expires_at, date
       FROM attendance_sessions
       WHERE class_id = ? AND pertemuan = ?`,
      [classId, pertemuan]
    );
  }

  async updateSessionTimer(
    classId: number,
    pertemuan: number,
    durationMinutes?: number | null,
    expiresAt?: string | null,
    isOpen?: boolean
  ): Promise<any> {
    await this.closeExpiredSessions();

    const timing = this.resolveExpiresAt(durationMinutes, expiresAt);
    const existing = await db.queryOne<{ id: number; is_open: number }>(
      `SELECT id, is_open FROM attendance_sessions
       WHERE class_id = ? AND pertemuan = ?`,
      [classId, pertemuan]
    );

    const shouldBeOpen = isOpen !== undefined ? isOpen : existing ? Boolean(existing.is_open) : true;

    if (shouldBeOpen) {
      await db.execute(
        `UPDATE attendance_sessions
         SET is_open = 0, closed_at = CURRENT_TIMESTAMP
         WHERE class_id = ? AND pertemuan != ? AND is_open = 1`,
        [classId, pertemuan]
      );
    }

    const now = new Date();
    if (existing) {
      await db.execute(
        `UPDATE attendance_sessions
         SET is_open = ?,
             opened_at = CASE WHEN ? = 1 AND opened_at IS NULL THEN ? ELSE opened_at END,
             closed_at = CASE WHEN ? = 1 THEN NULL ELSE COALESCE(closed_at, ?) END,
             duration_minutes = ?,
             expires_at = ?,
             date = CURDATE()
         WHERE id = ?`,
        [
          shouldBeOpen ? 1 : 0,
          shouldBeOpen ? 1 : 0,
          now,
          shouldBeOpen ? 1 : 0,
          now,
          timing.durationMinutes,
          shouldBeOpen ? timing.expiresAt : null,
          existing.id,
        ]
      );
    } else {
      await db.execute(
        `INSERT INTO attendance_sessions (class_id, pertemuan, is_open, opened_at, closed_at, duration_minutes, expires_at, date)
         VALUES (?, ?, ?, ?, ?, ?, ?, CURDATE())`,
        [
          classId,
          pertemuan,
          shouldBeOpen ? 1 : 0,
          shouldBeOpen ? now : null,
          shouldBeOpen ? null : now,
          timing.durationMinutes,
          shouldBeOpen ? timing.expiresAt : null,
        ]
      );
    }

    return db.queryOne(
      `SELECT id, class_id, pertemuan, is_open, opened_at, closed_at, duration_minutes, expires_at, date
       FROM attendance_sessions
       WHERE class_id = ? AND pertemuan = ?`,
      [classId, pertemuan]
    );
  }

  async getClassAttendanceDetail(classId: number, requestedPertemuan?: number) {
    await this.closeExpiredSessions();

    const classInfo = await db.queryOne<any>(
      `SELECT c.id, c.code, c.title, c.sks, c.prodi, c.semester, c.room, c.schedule,
              COUNT(ce.id) as enrolled_count
       FROM classes c
       LEFT JOIN class_enrollments ce ON c.id = ce.class_id
       WHERE c.id = ?
       GROUP BY c.id`,
      [classId]
    );

    if (!classInfo) return null;

    let targetPertemuan = requestedPertemuan;
    if (!targetPertemuan) {
      const openSession = await db.queryOne<{ pertemuan: number }>(
        `SELECT pertemuan FROM attendance_sessions
         WHERE class_id = ? AND is_open = 1
         ORDER BY pertemuan DESC LIMIT 1`,
        [classId]
      );

      if (openSession) {
        targetPertemuan = openSession.pertemuan;
      } else {
        const latestSession = await db.queryOne<{ max_p: number | null }>(
          `SELECT MAX(pertemuan) as max_p FROM (
             SELECT pertemuan FROM attendance_sessions WHERE class_id = ?
             UNION ALL
             SELECT pertemuan FROM attendances WHERE class_id = ?
           ) AS sub`,
          [classId, classId]
        );
        targetPertemuan = latestSession?.max_p || 1;
      }
    }

    const sessionRow = await db.queryOne<any>(
      `SELECT id, class_id, pertemuan, is_open, opened_at, closed_at, duration_minutes, expires_at, date
       FROM attendance_sessions
       WHERE class_id = ? AND pertemuan = ?`,
      [classId, targetPertemuan]
    );

    const students = await db.query<any>(
      `SELECT
         s.id as student_id,
         s.nim,
         s.name,
         s.email,
         s.prodi,
         a.id as attendance_id,
         a.status,
         a.notes,
         a.attachment_url,
         a.alasan_koreksi,
         a.audit_dosen,
         a.date,
         a.created_at,
         a.updated_at
       FROM class_enrollments ce
       JOIN students s ON ce.student_id = s.id
       LEFT JOIN attendances a
         ON a.class_id = ce.class_id
         AND a.student_id = ce.student_id
         AND a.pertemuan = ?
       WHERE ce.class_id = ?
       ORDER BY s.nim ASC`,
      [targetPertemuan, classId]
    );

    const normalizedStudents = students.map((row) => ({
      student_id: row.student_id,
      nim: row.nim,
      name: row.name,
      email: row.email,
      prodi: row.prodi,
      attendance_id: row.attendance_id || null,
      status: row.status || "belum",
      notes: row.notes || "",
      attachment_url: row.attachment_url || "",
      alasan_koreksi: row.alasan_koreksi || "",
      audit_dosen: Boolean(row.audit_dosen),
      date: row.date || null,
      created_at: row.created_at || null,
      updated_at: row.updated_at || null,
    }));

    const stats = {
      total: normalizedStudents.length,
      hadir: normalizedStudents.filter((s) => s.status === "hadir").length,
      izin: normalizedStudents.filter((s) => s.status === "izin").length,
      sakit: normalizedStudents.filter((s) => s.status === "sakit").length,
      alpa: normalizedStudents.filter((s) => s.status === "alpa").length,
      belum: normalizedStudents.filter((s) => s.status === "belum").length,
    };

    return {
      class: classInfo,
      session: {
        pertemuan: targetPertemuan,
        is_open: sessionRow ? Boolean(sessionRow.is_open) : false,
        opened_at: sessionRow?.opened_at || null,
        closed_at: sessionRow?.closed_at || null,
        duration_minutes: sessionRow?.duration_minutes ?? null,
        expires_at: sessionRow?.expires_at ?? null,
        date: sessionRow?.date || new Date().toISOString().slice(0, 10),
      },
      stats,
      students: normalizedStudents,
    };
  }

  async correctStudentAttendance(
    classId: number,
    studentId: number,
    pertemuan: number,
    status: "hadir" | "izin" | "sakit" | "alpa",
    alasanKoreksi: string
  ): Promise<any> {
    const existing = await db.queryOne<{ id: number }>(
      `SELECT id FROM attendances
       WHERE class_id = ? AND student_id = ? AND pertemuan = ?`,
      [classId, studentId, pertemuan]
    );

    if (existing) {
      await db.execute(
        `UPDATE attendances
         SET status = ?, alasan_koreksi = ?, audit_dosen = 1, updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [status, alasanKoreksi.trim(), existing.id]
      );

      return db.queryOne(
        `SELECT id, class_id, student_id, pertemuan, status, notes, attachment_url, alasan_koreksi, audit_dosen, date, created_at, updated_at
         FROM attendances WHERE id = ?`,
        [existing.id]
      );
    }

    const info = await db.execute(
      `INSERT INTO attendances (class_id, student_id, pertemuan, status, notes, alasan_koreksi, audit_dosen, date)
       VALUES (?, ?, ?, ?, ?, ?, 1, CURDATE())`,
      [classId, studentId, pertemuan, status, "Koreksi Dosen", alasanKoreksi.trim()]
    );

    return db.queryOne(
      `SELECT id, class_id, student_id, pertemuan, status, notes, attachment_url, alasan_koreksi, audit_dosen, date, created_at, updated_at
       FROM attendances WHERE id = ?`,
      [Number(info.insertId)]
    );
  }
}

export const attendanceRepository = new AttendanceRepository();
