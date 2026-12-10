import { db } from "../db.js";

export interface LecturerRecord {
  id: number;
  nidn: string;
  email: string;
  password_hash: string;
  name: string;
  title_prefix: string;
  title_suffix: string;
  phone: string;
  office_room: string;
  consult_hours: string;
  status: string;
  notif_achievement: number;
  notif_deadline: number;
  created_at: string;
}

export class LecturerRepository {
  async findByNidnOrEmail(identifier: string): Promise<LecturerRecord | null> {
    const row = await db.queryOne<LecturerRecord>(
      `SELECT id, nidn, email, password_hash, name, title_prefix, title_suffix, phone, office_room, consult_hours, status, notif_achievement, notif_deadline, created_at
       FROM lecturers
       WHERE nidn = ? OR email = ?`,
      [identifier.trim(), identifier.trim()]
    );
    return row || null;
  }

  async findById(id: number): Promise<(LecturerRecord & { fullName: string }) | null> {
    const row = await db.queryOne<LecturerRecord>(
      `SELECT id, nidn, email, password_hash, name, title_prefix, title_suffix, phone, office_room, consult_hours, status, notif_achievement, notif_deadline, created_at
       FROM lecturers
       WHERE id = ?`,
      [id]
    );
    if (!row) return null;
    const prefix = row.title_prefix ? `${row.title_prefix.trim()} ` : "";
    const suffix = row.title_suffix ? `, ${row.title_suffix.trim()}` : "";
    return {
      ...row,
      fullName: `${prefix}${row.name || ""}${suffix}`.trim() || row.name || "",
    };
  }

  async findAll(): Promise<any[]> {
    const rows = await db.query<any>(
      `SELECT l.id, l.nidn, l.email, l.name, l.title_prefix, l.title_suffix, l.phone,
              l.office_room, l.consult_hours, l.status, l.created_at,
              COUNT(c.id) as class_count
       FROM lecturers l
       LEFT JOIN classes c ON l.id = c.lecturer_id
       GROUP BY l.id
       ORDER BY l.name ASC`
    );
    return rows.map((r) => {
      const prefix = r.title_prefix ? `${r.title_prefix.trim()} ` : "";
      const suffix = r.title_suffix ? `, ${r.title_suffix.trim()}` : "";
      return {
        ...r,
        fullName: `${prefix}${r.name || ""}${suffix}`.trim() || r.name || "",
        total_classes: r.class_count || 0,
      };
    });
  }

  async checkDuplicate(nidn: string, email: string, excludeId?: number): Promise<LecturerRecord | null> {
    if (excludeId) {
      const row = await db.queryOne<LecturerRecord>(
        "SELECT id FROM lecturers WHERE (nidn = ? OR email = ?) AND id != ?",
        [nidn.trim(), email.trim(), excludeId]
      );
      return row || null;
    }
    const row = await db.queryOne<LecturerRecord>(
      "SELECT id FROM lecturers WHERE nidn = ? OR email = ?",
      [nidn.trim(), email.trim()]
    );
    return row || null;
  }

  async create(data: {
    nidn: string;
    email: string;
    passwordHash: string;
    name: string;
    titlePrefix?: string;
    titleSuffix?: string;
    phone?: string;
    officeRoom?: string;
    consultHours?: string;
  }): Promise<number> {
    const result = await db.execute(
      `INSERT INTO lecturers (nidn, email, password_hash, name, title_prefix, title_suffix, phone, office_room, consult_hours, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`,
      [
        data.nidn.trim(),
        data.email.trim(),
        data.passwordHash,
        data.name.trim(),
        data.titlePrefix?.trim() || "",
        data.titleSuffix?.trim() || "",
        data.phone?.trim() || "",
        data.officeRoom?.trim() || "",
        data.consultHours?.trim() || "",
      ]
    );
    return Number(result.insertId);
  }

  async update(
    id: number,
    data: {
      name?: string;
      titlePrefix?: string;
      titleSuffix?: string;
      phone?: string;
      officeRoom?: string;
      consultHours?: string;
      notifAchievement?: number | null;
      notifDeadline?: number | null;
    }
  ): Promise<void> {
    await db.execute(
      `UPDATE lecturers
       SET name = COALESCE(?, name),
           title_prefix = COALESCE(?, title_prefix),
           title_suffix = COALESCE(?, title_suffix),
           phone = COALESCE(?, phone),
           office_room = COALESCE(?, office_room),
           consult_hours = COALESCE(?, consult_hours),
           notif_achievement = COALESCE(?, notif_achievement),
           notif_deadline = COALESCE(?, notif_deadline)
       WHERE id = ?`,
      [
        data.name?.trim() || null,
        data.titlePrefix?.trim() || null,
        data.titleSuffix?.trim() || null,
        data.phone?.trim() || null,
        data.officeRoom?.trim() || null,
        data.consultHours?.trim() || null,
        data.notifAchievement !== undefined ? data.notifAchievement : null,
        data.notifDeadline !== undefined ? data.notifDeadline : null,
        id,
      ]
    );
  }

  async updateAdminFields(
    id: number,
    data: {
      nidn?: string;
      email?: string;
      name?: string;
      titlePrefix?: string;
      titleSuffix?: string;
      phone?: string;
      officeRoom?: string;
      consultHours?: string;
      status?: string;
    }
  ): Promise<void> {
    await db.execute(
      `UPDATE lecturers
       SET nidn = COALESCE(?, nidn),
           email = COALESCE(?, email),
           name = COALESCE(?, name),
           title_prefix = COALESCE(?, title_prefix),
           title_suffix = COALESCE(?, title_suffix),
           phone = COALESCE(?, phone),
           office_room = COALESCE(?, office_room),
           consult_hours = COALESCE(?, consult_hours),
           status = COALESCE(?, status)
       WHERE id = ?`,
      [
        data.nidn?.trim() || null,
        data.email?.trim() || null,
        data.name?.trim() || null,
        data.titlePrefix?.trim() || null,
        data.titleSuffix?.trim() || null,
        data.phone?.trim() || null,
        data.officeRoom?.trim() || null,
        data.consultHours?.trim() || null,
        data.status || null,
        id,
      ]
    );
  }

  async updateStatus(id: number, status: string): Promise<void> {
    await db.execute("UPDATE lecturers SET status = ? WHERE id = ?", [status, id]);
  }

  async updatePassword(id: number, passwordHash: string): Promise<void> {
    await db.execute("UPDATE lecturers SET password_hash = ? WHERE id = ?", [passwordHash, id]);
  }

  async delete(id: number): Promise<void> {
    await db.execute("DELETE FROM lecturers WHERE id = ?", [id]);
  }

  async countByLecturerId(lecturerId: number): Promise<number> {
    const row = await db.queryOne<{ count: number }>(
      "SELECT COUNT(id) as count FROM classes WHERE lecturer_id = ?",
      [lecturerId]
    );
    return row?.count || 0;
  }
}

export const lecturerRepository = new LecturerRepository();
