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
  updatePasswordHash(userId: string, passwordHash: string): void;
}
