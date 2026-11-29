import { z } from "zod";

export const toggleSessionDto = z.object({
  classId: z.number().int().positive("ID Kelas tidak valid."),
  pertemuan: z.number().int().min(1).max(32).default(1),
  isOpen: z.boolean(),
  durationMinutes: z.number().int().min(1).max(480).nullable().optional(),
  expiresAt: z.string().datetime({ offset: true }).nullable().optional(),
});

export type ToggleSessionDto = z.infer<typeof toggleSessionDto>;

export const updateSessionTimerDto = z.object({
  classId: z.number().int().positive("ID Kelas tidak valid."),
  pertemuan: z.number().int().min(1).max(32).default(1),
  durationMinutes: z.number().int().min(1).max(480).nullable().optional(),
  expiresAt: z.string().datetime({ offset: true }).nullable().optional(),
  isOpen: z.boolean().optional(),
});

export type UpdateSessionTimerDto = z.infer<typeof updateSessionTimerDto>;

export const correctAttendanceDto = z.object({
  pertemuan: z.number().int().min(1).max(32).default(1),
  status: z.preprocess(
    (val) => (typeof val === "string" ? val.toLowerCase().trim() : val),
    z.enum(["hadir", "izin", "sakit", "alpa"])
  ),
  alasan_koreksi: z
    .string()
    .trim()
    .min(3, "Alasan koreksi wajib diisi minimal 3 karakter untuk audit log dosen."),
});

export type CorrectAttendanceDto = z.infer<typeof correctAttendanceDto>;

