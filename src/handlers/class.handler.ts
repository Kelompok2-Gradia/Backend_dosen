import { Response } from "express";
import { ClassRepository, classRepository } from "../repositories/class.repository.js";
import { StudentRepository, studentRepository } from "../repositories/student.repository.js";
import { GradeRepository, gradeRepository } from "../repositories/grade.repository.js";
import { AuthRequest } from "../middleware/auth.js";
import { CreateClassDto, UpdateClassDto, EnrollStudentDto, CreateAssignmentDto } from "../dto/class.dto.js";
import { realtimeService } from "../services/realtime.service.js";

export class ClassHandler {
  constructor(
    private classRepo: ClassRepository = classRepository,
    private studentRepo: StudentRepository = studentRepository,
    private gradeRepo: GradeRepository = gradeRepository
  ) {}

  getClasses = async (req: AuthRequest, res: Response): Promise<void> => {
    const lecturerId = req.user!.id;
    const classes = await this.classRepo.findAllByLecturerId(lecturerId);
    res.json({ classes });
  };

  createClass = async (req: AuthRequest, res: Response): Promise<void> => {
    const lecturerId = req.user!.id;
    const data = req.body as CreateClassDto;

    const classId = await this.classRepo.create({
      lecturerId,
      code: data.code,
      title: data.title,
      sks: data.sks,
      prodi: data.prodi,
      semester: data.semester,
      capacity: data.capacity,
      schedule: data.schedule,
      room: data.room,
    });

    res.status(201).json({
      message: "Kelas berhasil dibuat.",
      classId,
    });
  };

  getClassDetail = async (req: AuthRequest, res: Response): Promise<void> => {
    const lecturerId = req.user!.id;
    const classId = Number(req.params.id);

    const classData = await this.classRepo.findByIdAndLecturerId(classId, lecturerId);
    if (!classData) {
      res.status(404).json({ error: "Kelas tidak ditemukan atau Anda tidak memiliki akses." });
      return;
    }

    const students = await this.studentRepo.findEnrolledByClassId(classId);
    res.json({ class: classData, students });
  };

  enrollStudent = async (req: AuthRequest, res: Response): Promise<void> => {
    const lecturerId = req.user!.id;
    const classId = Number(req.params.id);
    const { nim, name, email, prodi } = req.body as EnrollStudentDto;

    const classCheck = await this.classRepo.findByIdAndLecturerId(classId, lecturerId);
    if (!classCheck) {
      res.status(403).json({ error: "Akses ditolak atau kelas tidak ditemukan." });
      return;
    }

    const studentId = await this.studentRepo.upsert({
      nim,
      name,
      email: email || `${nim}@student.kampus.ac.id`,
      prodi: prodi || classCheck.prodi,
      status: "Aktif",
    });

    const existingEnrollment = await this.studentRepo.findEnrollment(classId, studentId);
    if (existingEnrollment) {
      res.status(400).json({ error: "Mahasiswa ini sudah terdaftar di kelas." });
      return;
    }

    const enrollmentId = await this.studentRepo.enrollStudent(classId, studentId);
    await this.gradeRepo.initEmptyGrade(enrollmentId);

    res.status(201).json({
      message: "Mahasiswa berhasil ditambahkan ke kelas.",
      enrollmentId,
    });
  };

  updateClass = async (req: AuthRequest, res: Response): Promise<void> => {
    const lecturerId = req.user!.id;
    const classId = Number(req.params.id);

    const isOwner = await this.classRepo.findByIdAndLecturerId(classId, lecturerId);
    if (!isOwner) {
      res.status(403).json({ error: "Akses ditolak atau kelas tidak ditemukan." });
      return;
    }

    await this.classRepo.update(classId, lecturerId, req.body as UpdateClassDto);
    res.json({ message: "Detail kelas berhasil diperbarui." });
  };

  deleteClass = async (req: AuthRequest, res: Response): Promise<void> => {
    const lecturerId = req.user!.id;
    const classId = Number(req.params.id);

    const isOwner = await this.classRepo.findByIdAndLecturerId(classId, lecturerId);
    if (!isOwner) {
      res.status(403).json({ error: "Akses ditolak atau kelas tidak ditemukan." });
      return;
    }

    await this.classRepo.delete(classId, lecturerId);
    res.json({ message: "Kelas berhasil dihapus." });
  };

  unenrollStudent = async (req: AuthRequest, res: Response): Promise<void> => {
    const lecturerId = req.user!.id;
    const classId = Number(req.params.classId);
    const studentId = Number(req.params.studentId);

    const isOwner = await this.classRepo.findByIdAndLecturerId(classId, lecturerId);
    if (!isOwner) {
      res.status(403).json({ error: "Akses ditolak." });
      return;
    }

    await this.studentRepo.unenrollStudent(classId, studentId);
    res.json({ message: "Mahasiswa berhasil dikeluarkan dari kelas." });
  };

  getClassAssignments = async (req: AuthRequest, res: Response): Promise<void> => {
    const lecturerId = req.user!.id;
    const classId = Number(req.params.id);

    if (isNaN(classId)) {
      res.status(400).json({ error: "ID Kelas tidak valid." });
      return;
    }

    const classCheck = await this.classRepo.findByIdAndLecturerId(classId, lecturerId);
    if (!classCheck) {
      res.status(403).json({ error: "Akses ditolak atau kelas tidak ditemukan." });
      return;
    }

    const assignments = await this.classRepo.getClassAssignments(classId);
    res.json({ assignments });
  };

  createAssignment = async (req: AuthRequest, res: Response): Promise<void> => {
    const lecturerId = req.user!.id;
    const classId = Number(req.params.id);
    const body = req.body as CreateAssignmentDto;

    if (isNaN(classId)) {
      res.status(400).json({ error: "ID Kelas tidak valid." });
      return;
    }

    const classCheck = await this.classRepo.findByIdAndLecturerId(classId, lecturerId);
    if (!classCheck) {
      res.status(403).json({ error: "Akses ditolak atau kelas tidak ditemukan." });
      return;
    }

    const assignment = await this.classRepo.createAssignment(classId, body);

    realtimeService.emitToClassStudents(classId, "assignment_created", {
      assignmentId: assignment.id,
      title: assignment.title,
      deadline: assignment.deadline,
    });
    realtimeService.notifyClassStudents(
      classId,
      "reminder",
      `Tugas Baru ${classCheck.code}`,
      `Dosen menambahkan tugas "${assignment.title}" pada ${classCheck.title}. Tenggat: ${assignment.deadline}.`
    );

    res.status(201).json({
      message: "Tugas baru berhasil dibuat dan dikirim ke mahasiswa.",
      assignment,
    });
  };

  getAssignmentSubmissions = async (req: AuthRequest, res: Response): Promise<void> => {
    const lecturerId = req.user!.id;
    const classId = Number(req.params.id);
    const assignmentId = Number(req.params.assignmentId);

    if (isNaN(classId) || isNaN(assignmentId)) {
      res.status(400).json({ error: "ID Kelas atau Tugas tidak valid." });
      return;
    }

    const classCheck = await this.classRepo.findByIdAndLecturerId(classId, lecturerId);
    if (!classCheck) {
      res.status(403).json({ error: "Akses ditolak atau kelas tidak ditemukan." });
      return;
    }

    const assignment = await this.classRepo.findAssignmentByIdAndClassId(assignmentId, classId);
    if (!assignment) {
      res.status(404).json({ error: "Tugas tidak ditemukan di kelas ini." });
      return;
    }

    const submissions = await this.classRepo.getAssignmentSubmissions(classId, assignmentId);
    res.json({ assignment, submissions });
  };
}

export const classHandler = new ClassHandler();
