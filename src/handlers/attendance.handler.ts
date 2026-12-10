import { Response } from "express";
import { AuthRequest } from "../middleware/auth.js";
import { ClassRepository, classRepository } from "../repositories/class.repository.js";
import { AttendanceRepository, attendanceRepository } from "../repositories/attendance.repository.js";
import { CorrectAttendanceDto, ToggleSessionDto, UpdateSessionTimerDto } from "../dto/attendance.dto.js";
import { realtimeService } from "../services/realtime.service.js";

export class AttendanceHandler {
  constructor(
    private attendanceRepo: AttendanceRepository = attendanceRepository,
    private classRepo: ClassRepository = classRepository
  ) {}

  getSchedule = async (req: AuthRequest, res: Response): Promise<void> => {
    const lecturerId = req.user!.id;
    const classes = await this.attendanceRepo.getLecturerSchedule(lecturerId);
    res.json({ classes });
  };

  toggleSession = async (req: AuthRequest, res: Response): Promise<void> => {
    const lecturerId = req.user!.id;
    const { classId, pertemuan, isOpen, durationMinutes, expiresAt } = req.body as ToggleSessionDto;

    const classCheck = await this.classRepo.findByIdAndLecturerId(classId, lecturerId);
    if (!classCheck) {
      res.status(403).json({ error: "Akses ditolak atau kelas tidak ditemukan." });
      return;
    }

    const session = await this.attendanceRepo.toggleSession(classId, pertemuan, isOpen, durationMinutes, expiresAt);
    realtimeService.emitToClassStudents(classId, "attendance_updated", {
      pertemuan,
      isOpen,
      expiresAt: session.expires_at ?? null,
    });
    realtimeService.emitToClassLecturer(classId, "attendance_updated", {
      pertemuan,
      isOpen,
      expiresAt: session.expires_at ?? null,
    });
    if (isOpen) {
      const deadlineText = session.expires_at
        ? ` Batas waktu hingga ${new Date(session.expires_at).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })} WIB.`
        : "";
      realtimeService.notifyClassStudents(
        classId,
        "pengumuman",
        `Presensi ${classCheck.code} Dibuka`,
        `Sesi presensi Pertemuan ${pertemuan} untuk ${classCheck.title} telah dibuka.${deadlineText} Silakan lakukan presensi.`
      );
    }
    res.json({
      message: isOpen
        ? `Sesi presensi Pertemuan ${pertemuan} dibuka untuk mahasiswa.`
        : `Sesi presensi Pertemuan ${pertemuan} telah ditutup.`,
      session: {
        ...session,
        is_open: Boolean(session.is_open),
      },
    });
  };

  updateSessionTimer = async (req: AuthRequest, res: Response): Promise<void> => {
    const lecturerId = req.user!.id;
    const { classId, pertemuan, durationMinutes, expiresAt, isOpen } = req.body as UpdateSessionTimerDto;

    const classCheck = await this.classRepo.findByIdAndLecturerId(classId, lecturerId);
    if (!classCheck) {
      res.status(403).json({ error: "Akses ditolak atau kelas tidak ditemukan." });
      return;
    }

    const session = await this.attendanceRepo.updateSessionTimer(
      classId,
      pertemuan,
      durationMinutes,
      expiresAt,
      isOpen
    );

    realtimeService.emitToClassStudents(classId, "attendance_updated", {
      pertemuan,
      isOpen: Boolean(session.is_open),
      expiresAt: session.expires_at ?? null,
    });
    realtimeService.emitToClassLecturer(classId, "attendance_updated", {
      pertemuan,
      isOpen: Boolean(session.is_open),
      expiresAt: session.expires_at ?? null,
    });

    if (session.is_open && session.expires_at) {
      const jamTutup = new Date(session.expires_at).toLocaleTimeString("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
      });
      realtimeService.notifyClassStudents(
        classId,
        "pengumuman",
        `Waktu Presensi ${classCheck.code} Diperbarui`,
        `Sesi presensi Pertemuan ${pertemuan} (${classCheck.title}) aktif hingga ${jamTutup} WIB.`
      );
    }

    res.json({
      message: session.expires_at
        ? `Waktu presensi Pertemuan ${pertemuan} diatur hingga ${new Date(session.expires_at).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })} WIB.`
        : `Batas waktu presensi Pertemuan ${pertemuan} diatur tanpa batas waktu.`,
      session: {
        ...session,
        is_open: Boolean(session.is_open),
      },
    });
  };

  getClassAttendance = async (req: AuthRequest, res: Response): Promise<void> => {
    const lecturerId = req.user!.id;
    const classId = Number(req.params.classId);
    const pertemuanParam = req.query.pertemuan ? Number(req.query.pertemuan) : undefined;

    if (isNaN(classId)) {
      res.status(400).json({ error: "ID Kelas tidak valid." });
      return;
    }

    const classCheck = await this.classRepo.findByIdAndLecturerId(classId, lecturerId);
    if (!classCheck) {
      res.status(403).json({ error: "Akses ditolak atau kelas tidak ditemukan." });
      return;
    }

    const detail = await this.attendanceRepo.getClassAttendanceDetail(
      classId,
      pertemuanParam && !isNaN(pertemuanParam) ? pertemuanParam : undefined
    );

    if (!detail) {
      res.status(404).json({ error: "Kelas tidak ditemukan." });
      return;
    }

    res.json(detail);
  };

  correctStudentAttendance = async (req: AuthRequest, res: Response): Promise<void> => {
    const lecturerId = req.user!.id;
    const classId = Number(req.params.classId);
    const studentId = Number(req.params.studentId);
    const { pertemuan, status, alasan_koreksi } = req.body as CorrectAttendanceDto;

    if (isNaN(classId) || isNaN(studentId)) {
      res.status(400).json({ error: "ID Kelas atau Mahasiswa tidak valid." });
      return;
    }

    const classCheck = await this.classRepo.findByIdAndLecturerId(classId, lecturerId);
    if (!classCheck) {
      res.status(403).json({ error: "Akses ditolak atau kelas tidak ditemukan." });
      return;
    }

    const updated = await this.attendanceRepo.correctStudentAttendance(
      classId,
      studentId,
      pertemuan,
      status,
      alasan_koreksi
    );

    realtimeService.emitToUser("student", studentId, "attendance_updated", {
      classId,
      pertemuan,
      status,
    });
    realtimeService.emitToClassLecturer(classId, "attendance_updated", {
      studentId,
      pertemuan,
      status,
    });
    realtimeService.notifyStudent(
      studentId,
      "pengumuman",
      `Koreksi Kehadiran ${classCheck.code}`,
      `Status kehadiran Anda pada Pertemuan ${pertemuan} (${classCheck.title}) telah dikoreksi dosen menjadi "${status}".`
    );

    res.json({
      message: "Status kehadiran berhasil dikoreksi dan dicatat dalam audit log dosen.",
      attendance: {
        ...updated,
        audit_dosen: Boolean(updated.audit_dosen),
      },
    });
  };
}

export const attendanceHandler = new AttendanceHandler();
