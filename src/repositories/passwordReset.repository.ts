import { db } from "../db.js";

export interface PasswordResetTokenRecord {
  id: number;
  lecturer_id: number;
  token_hash: string;
  expires_at: string;
  used_at: string | null;
  requested_by: "self" | "admin";
  created_by_admin_id: number | null;
  created_at: string;
}

export class PasswordResetRepository {
  async createToken(params: {
    lecturerId: number;
    tokenHash: string;
    ttlMinutes: number;
    requestedBy: "self" | "admin";
    createdByAdminId?: number | null;
  }): Promise<number> {
    await db.execute(
      "UPDATE password_reset_tokens SET used_at = CURRENT_TIMESTAMP WHERE lecturer_id = ? AND used_at IS NULL",
      [params.lecturerId]
    );

    const result = await db.execute(
      `INSERT INTO password_reset_tokens (lecturer_id, token_hash, expires_at, requested_by, created_by_admin_id)
       VALUES (?, ?, DATE_ADD(NOW(), INTERVAL ? MINUTE), ?, ?)`,
      [
        params.lecturerId,
        params.tokenHash,
        params.ttlMinutes,
        params.requestedBy,
        params.createdByAdminId ?? null,
      ]
    );

    return Number(result.insertId);
  }

  async findValidByTokenHash(tokenHash: string): Promise<PasswordResetTokenRecord | null> {
    const row = await db.queryOne<PasswordResetTokenRecord>(
      `SELECT id, lecturer_id, token_hash, expires_at, used_at, requested_by, created_by_admin_id, created_at
       FROM password_reset_tokens
       WHERE token_hash = ?
         AND used_at IS NULL
         AND expires_at > NOW()`,
      [tokenHash]
    );

    return row ?? null;
  }

  async deleteById(id: number): Promise<void> {
    await db.execute("DELETE FROM password_reset_tokens WHERE id = ?", [id]);
  }

  async markUsedAndUpdateLecturerPassword(
    tokenId: number,
    lecturerId: number,
    passwordHash: string
  ): Promise<void> {
    const conn = await db.getConnection();
    await conn.beginTransaction();
    try {
      const [tokenUpdate]: any = await conn.execute(
        `UPDATE password_reset_tokens
         SET used_at = CURRENT_TIMESTAMP
         WHERE id = ? AND used_at IS NULL`,
        [tokenId]
      );

      if (Number(tokenUpdate.affectedRows) !== 1) {
        throw new Error("TOKEN_ALREADY_USED");
      }

      await conn.execute("UPDATE lecturers SET password_hash = ? WHERE id = ?", [
        passwordHash,
        lecturerId,
      ]);
      await conn.execute(
        `UPDATE password_reset_tokens
         SET used_at = CURRENT_TIMESTAMP
         WHERE lecturer_id = ? AND used_at IS NULL`,
        [lecturerId]
      );
      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }
}

export const passwordResetRepository = new PasswordResetRepository();
