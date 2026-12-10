-- =====================================================================
-- GRADIA ACADEMIC PORTAL - DATABASE SCHEMA (MYSQL / INNODB)
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. TABEL ADMINS (Superadmin & Staf Akademik)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS admins (
    id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(100) UNIQUE NOT NULL,
    email VARCHAR(191) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    name VARCHAR(255) NOT NULL,
    role VARCHAR(50) DEFAULT 'superadmin',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 2. TABEL LECTURERS (Dosen Pengampu)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS lecturers (
    id INT AUTO_INCREMENT PRIMARY KEY,
    nidn VARCHAR(50) UNIQUE NOT NULL,
    email VARCHAR(191) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    name VARCHAR(255) NOT NULL,
    title_prefix VARCHAR(50) DEFAULT '',
    title_suffix VARCHAR(50) DEFAULT '',
    phone VARCHAR(50) DEFAULT '',
    office_room VARCHAR(100) DEFAULT '',
    consult_hours VARCHAR(255) DEFAULT '',
    status ENUM('active', 'inactive') DEFAULT 'active',
    notif_achievement TINYINT(1) DEFAULT 1,
    notif_deadline TINYINT(1) DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_lecturers_nidn (nidn)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 3. TABEL CLASSES (Mata Kuliah / Kelas Perkuliahan)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS classes (
    id INT AUTO_INCREMENT PRIMARY KEY,
    lecturer_id INT NOT NULL,
    code VARCHAR(50) NOT NULL,
    title VARCHAR(255) NOT NULL,
    sks INT NOT NULL DEFAULT 3,
    prodi VARCHAR(150) NOT NULL,
    semester INT NOT NULL DEFAULT 1,
    academic_year VARCHAR(100) DEFAULT '2024/2025 Ganjil',
    capacity INT DEFAULT 40,
    schedule VARCHAR(255) DEFAULT '',
    room VARCHAR(100) DEFAULT '',
    weight_tugas DOUBLE DEFAULT 0.25,
    weight_uts DOUBLE DEFAULT 0.35,
    weight_uas DOUBLE DEFAULT 0.40,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_classes_lecturer (lecturer_id),
    FOREIGN KEY (lecturer_id) REFERENCES lecturers(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 4. TABEL STUDENTS (Data Mahasiswa)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS students (
    id INT AUTO_INCREMENT PRIMARY KEY,
    nim VARCHAR(50) UNIQUE NOT NULL,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(191) UNIQUE NOT NULL,
    password_hash VARCHAR(255) DEFAULT '',
    prodi VARCHAR(150) NOT NULL,
    status VARCHAR(50) DEFAULT 'Aktif',
    INDEX idx_students_nim (nim)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 5. TABEL CLASS_ENROLLMENTS (Pendaftaran Mahasiswa ke Kelas)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS class_enrollments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    class_id INT NOT NULL,
    student_id INT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_class_student (class_id, student_id),
    INDEX idx_enrollments_class (class_id),
    INDEX idx_enrollments_student (student_id),
    FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE CASCADE,
    FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 6. TABEL GRADES (Komponen Nilai & AI Feedback OBE)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS grades (
    id INT AUTO_INCREMENT PRIMARY KEY,
    enrollment_id INT UNIQUE NOT NULL,
    tugas DOUBLE DEFAULT NULL,
    uts DOUBLE DEFAULT NULL,
    uas DOUBLE DEFAULT NULL,
    final_score DOUBLE DEFAULT NULL,
    letter_grade VARCHAR(10) DEFAULT NULL,
    status VARCHAR(50) DEFAULT 'Belum lengkap',
    ai_feedback TEXT DEFAULT NULL,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_grades_enrollment (enrollment_id),
    FOREIGN KEY (enrollment_id) REFERENCES class_enrollments(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 6B. TABEL GRADE_QUESTION_ITEMS (Rincian Nilai Per Butir Soal)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS grade_question_items (
    id INT AUTO_INCREMENT PRIMARY KEY,
    enrollment_id INT NOT NULL,
    component ENUM('tugas', 'uts', 'uas') NOT NULL,
    question_number INT NOT NULL,
    question_title VARCHAR(255) NOT NULL,
    score DOUBLE NOT NULL DEFAULT 0,
    max_score DOUBLE NOT NULL DEFAULT 100,
    comment TEXT DEFAULT NULL,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_grade_question (enrollment_id, component, question_number),
    FOREIGN KEY (enrollment_id) REFERENCES class_enrollments(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 7. TABEL PASSWORD_RESET_TOKENS (Token Reset Sandi Dosen Sekali Pakai)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS password_reset_tokens (
    id INT AUTO_INCREMENT PRIMARY KEY,
    lecturer_id INT NOT NULL,
    token_hash VARCHAR(255) UNIQUE NOT NULL,
    expires_at DATETIME NOT NULL,
    used_at DATETIME DEFAULT NULL,
    requested_by ENUM('self', 'admin') NOT NULL DEFAULT 'self',
    created_by_admin_id INT DEFAULT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_password_reset_tokens_hash (token_hash),
    INDEX idx_password_reset_tokens_lecturer (lecturer_id),
    FOREIGN KEY (lecturer_id) REFERENCES lecturers(id) ON DELETE CASCADE,
    FOREIGN KEY (created_by_admin_id) REFERENCES admins(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 8. TABEL ATTENDANCES (Presensi Mahasiswa per Pertemuan)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS attendances (
    id INT AUTO_INCREMENT PRIMARY KEY,
    class_id INT NOT NULL,
    student_id INT NOT NULL,
    pertemuan INT NOT NULL DEFAULT 1,
    status ENUM('hadir', 'izin', 'sakit', 'alpa') NOT NULL,
    notes TEXT DEFAULT NULL,
    attachment_url VARCHAR(500) DEFAULT '',
    alasan_koreksi TEXT DEFAULT NULL,
    audit_dosen TINYINT(1) DEFAULT 0,
    date DATE DEFAULT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_attendance_class_student_pertemuan (class_id, student_id, pertemuan),
    INDEX idx_attendances_student (student_id),
    INDEX idx_attendances_class (class_id),
    FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE CASCADE,
    FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 8B. TABEL ATTENDANCE_SESSIONS (Sesi Buka/Tutup Presensi per Pertemuan)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS attendance_sessions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    class_id INT NOT NULL,
    pertemuan INT NOT NULL DEFAULT 1,
    is_open TINYINT(1) NOT NULL DEFAULT 0,
    opened_at DATETIME DEFAULT NULL,
    closed_at DATETIME DEFAULT NULL,
    duration_minutes INT DEFAULT NULL,
    expires_at DATETIME DEFAULT NULL,
    date DATE DEFAULT NULL,
    UNIQUE KEY uq_attendance_session (class_id, pertemuan),
    FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 9. TABEL ASSIGNMENTS (Tugas Perkuliahan) & SUBMISSIONS
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS assignments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    class_id INT NOT NULL,
    title VARCHAR(255) NOT NULL,
    description TEXT DEFAULT NULL,
    deadline DATETIME NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_assignments_class (class_id),
    FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS assignment_submissions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    assignment_id INT NOT NULL,
    student_id INT NOT NULL,
    file_url VARCHAR(500) DEFAULT '',
    notes TEXT DEFAULT NULL,
    submitted_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    status ENUM('Terkumpul', 'Terlambat', 'Dinilai') DEFAULT 'Terkumpul',
    score DOUBLE DEFAULT NULL,
    UNIQUE KEY uq_submission_assignment_student (assignment_id, student_id),
    INDEX idx_submissions_student (student_id),
    FOREIGN KEY (assignment_id) REFERENCES assignments(id) ON DELETE CASCADE,
    FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 10. TABEL NOTIFICATIONS (Pemberitahuan Mahasiswa)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS notifications (
    id INT AUTO_INCREMENT PRIMARY KEY,
    student_id INT NOT NULL,
    category ENUM('nilai', 'pengumuman', 'reminder', 'sistem') NOT NULL,
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    is_read TINYINT(1) DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_notifications_student (student_id),
    FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 11. TABEL GRADE_REVIEWS (Pengajuan Review / Sanggahan Nilai)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS grade_reviews (
    id INT AUTO_INCREMENT PRIMARY KEY,
    student_id INT NOT NULL,
    class_id INT NOT NULL,
    component VARCHAR(50) NOT NULL,
    current_score VARCHAR(50) NOT NULL,
    reason TEXT NOT NULL,
    status ENUM('pending', 'approved', 'rejected') DEFAULT 'pending',
    lecturer_response TEXT DEFAULT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_reviews_student (student_id),
    FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
    FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
