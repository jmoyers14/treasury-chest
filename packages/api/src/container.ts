import "reflect-metadata";
import {
  container as rootContainer,
  type DependencyContainer,
  Lifecycle,
} from "tsyringe";
import { openDatabase } from "./data-access/Database.ts";
import {
  DATABASE_TOKEN,
  TRANSACTION_TOKEN,
  USER_REPOSITORY_TOKEN,
} from "./data-access/tokens.ts";
import { TransactionImpl } from "./data-access/Transaction/TransactionImpl.ts";
import { UserRepositoryImpl } from "./data-access/repositories/UserRepository/UserRepositoryImpl.ts";
import { SystemClock } from "./integrations/Clock/SystemClock.ts";
import { CLOCK_TOKEN } from "./integrations/tokens.ts";
import { SessionServiceImpl } from "./services/SessionService/SessionServiceImpl.ts";
import {
  SESSION_SECRET_TOKEN,
  SESSION_SERVICE_TOKEN,
  USER_SERVICE_TOKEN,
} from "./services/tokens.ts";
import { UserServiceImpl } from "./services/UserService/UserServiceImpl.ts";

export interface ContainerOptions {
  databasePath: string;
  sessionSecret: string;
}

/**
 * The composition root: the only place that names an Impl. Each call returns a
 * fresh child container, so a test can swap a port with registerInstance
 * without touching any other test.
 */
export const buildContainer = ({
  databasePath,
  sessionSecret,
}: ContainerOptions): DependencyContainer => {
  const container = rootContainer.createChildContainer();
  const perContainer = { lifecycle: Lifecycle.ContainerScoped };

  container.registerInstance(DATABASE_TOKEN, openDatabase(databasePath));
  container.registerInstance(SESSION_SECRET_TOKEN, sessionSecret);
  container.register(
    TRANSACTION_TOKEN,
    { useClass: TransactionImpl },
    perContainer,
  );
  container.register(
    USER_REPOSITORY_TOKEN,
    { useClass: UserRepositoryImpl },
    perContainer,
  );
  container.register(CLOCK_TOKEN, { useClass: SystemClock }, perContainer);
  container.register(
    USER_SERVICE_TOKEN,
    { useClass: UserServiceImpl },
    perContainer,
  );
  container.register(
    SESSION_SERVICE_TOKEN,
    { useClass: SessionServiceImpl },
    perContainer,
  );

  return container;
};
