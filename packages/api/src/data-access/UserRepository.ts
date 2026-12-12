import { inject, injectable } from "tsyringe";
import type { Database } from "./Database.ts";
import { DATABASE_TOKEN } from "./tokens.ts";

export interface User {
  id: string;
  email: string;
  passwordHash: string;
  createdAt: string;
}

export interface UserRepository {
  byId(id: string): User | null;
  byEmail(email: string): User | null;
  insert(user: User): User;
}

interface UserRow {
  id: string;
  email: string;
  password_hash: string;
  created_at: string;
}

@injectable()
export class UserRepositoryImpl implements UserRepository {
  constructor(@inject(DATABASE_TOKEN) private readonly db: Database) {}

  byId(id: string): User | null {
    const row = this.db
      .prepare<[string], UserRow>("SELECT * FROM users WHERE id = ?")
      .get(id);
    return row ? this.buildUser(row) : null;
  }

  byEmail(email: string): User | null {
    const row = this.db
      .prepare<[string], UserRow>("SELECT * FROM users WHERE email = ?")
      .get(email);
    return row ? this.buildUser(row) : null;
  }

  insert(user: User): User {
    this.db
      .prepare(
        "INSERT INTO users (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)",
      )
      .run(user.id, user.email, user.passwordHash, user.createdAt);
    return user;
  }

  private buildUser(row: UserRow): User {
    return {
      id: row.id,
      email: row.email,
      passwordHash: row.password_hash,
      createdAt: row.created_at,
    };
  }
}
