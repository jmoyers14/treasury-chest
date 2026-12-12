import type { User } from "../../data-access/repositories/UserRepository/UserRepository.ts";

export interface Credentials {
  email: string;
  password: string;
}

export interface UserService {
  ensureDemoUser(): User;
  byId(userId: string): User | null;
  /** Returns the user, or throws InvalidCredentialsError. */
  login(credentials: Credentials): User;
}
