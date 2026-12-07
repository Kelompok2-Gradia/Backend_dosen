import { z } from "zod";

export const gradeItemDto = z.object({
  enrollmentId: z.coerce.number().int().positive().optional(),
  enrollment_id: z.coerce.number().int().positive().optional(),
  id: z.coerce.number().int().positive().optional(),
  tugas: z.coerce.number().min(0).max(100).nullable().optional(),
  uts: z.coerce.number().min(0).max(100).nullable().optional(),
  uas: z.coerce.number().min(0).max(100).nullable().optional(),
  status: z.string().optional(),
  aiFeedback: z.string().nullable().optional(),
  ai_feedback: z.string().nullable().optional(),
}).refine(data => data.enrollmentId || data.enrollment_id || data.id, {
  message: "Enrollment ID wajib disediakan untuk setiap komponen nilai.",
});

export const gradeWeightsDto = z.object({
  tugas: z.coerce.number().min(0).max(100),
  uts: z.coerce.number().min(0).max(100),
  uas: z.coerce.number().min(0).max(100),
}).optional();

export const batchUpdateGradesDto = z.object({
  items: z.array(gradeItemDto).optional(),
  grades: z.array(gradeItemDto).optional(),
  weights: gradeWeightsDto,
}).refine(data => (data.items && data.items.length > 0) || (data.grades && data.grades.length > 0), {
  message: "Data nilai (items atau grades) tidak boleh kosong.",
});

export const importGradeRowDto = z.object({
  nim: z.union([z.string(), z.number()]).transform(v => String(v).trim()),
  nama: z.string().trim().optional(),
  name: z.string().trim().optional(),
  tugas: z.coerce.number().min(0).max(100).nullable().optional(),
  uts: z.coerce.number().min(0).max(100).nullable().optional(),
  uas: z.coerce.number().min(0).max(100).nullable().optional(),
});

export const importGradesDto = z.object({
  rows: z.array(importGradeRowDto).min(1, "Data import Excel tidak boleh kosong."),
});

export const questionGradeItemDto = z.object({
  question_number: z.coerce.number().int().positive(),
  question_title: z.string().trim().min(1, "Judul atau nomor soal wajib diisi."),
  score: z.coerce.number().min(0),
  max_score: z.coerce.number().positive("Skor maksimal harus lebih dari 0."),
  comment: z.string().optional().default(""),
}).refine(data => data.score <= data.max_score, {
  message: "Nilai soal tidak boleh melebihi skor maksimal.",
});

export const updateQuestionItemsDto = z.object({
  enrollmentId: z.coerce.number().int().positive(),
  component: z.enum(["tugas", "uts", "uas"]),
  items: z.array(questionGradeItemDto),
  syncComponentScore: z.boolean().optional().default(true),
});

export type GradeItemDto = z.infer<typeof gradeItemDto>;
export type BatchUpdateGradesDto = z.infer<typeof batchUpdateGradesDto>;
export type ImportGradeRowDto = z.infer<typeof importGradeRowDto>;
export type ImportGradesDto = z.infer<typeof importGradesDto>;
export type QuestionGradeItemDto = z.infer<typeof questionGradeItemDto>;
export type UpdateQuestionItemsDto = z.infer<typeof updateQuestionItemsDto>;

