import type { User } from "../../data-access/repositories/UserRepository/UserRepository.ts";

export interface UserService {
  ensureDemoUser(): User;
  byId(userId: string): User | null;
}
