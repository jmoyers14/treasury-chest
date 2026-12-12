import "reflect-metadata";
import {
  container as rootContainer,
  type DependencyContainer,
  Lifecycle,
} from "tsyringe";
import { openDatabase } from "./data-access/Database.ts";
import { CurveRepositoryImpl } from "./data-access/repositories/CurveRepository/CurveRepositoryImpl.ts";
import { OrderRepositoryImpl } from "./data-access/repositories/OrderRepository/OrderRepositoryImpl.ts";
import { UserRepositoryImpl } from "./data-access/repositories/UserRepository/UserRepositoryImpl.ts";
import {
  CURVE_REPOSITORY_TOKEN,
  DATABASE_TOKEN,
  ORDER_REPOSITORY_TOKEN,
  TRANSACTION_TOKEN,
  USER_REPOSITORY_TOKEN,
} from "./data-access/tokens.ts";
import { TransactionImpl } from "./data-access/Transaction/TransactionImpl.ts";
import { SystemClock } from "./integrations/Clock/SystemClock.ts";
import { TreasuryXmlSource } from "./integrations/CurveSource/TreasuryXmlSource.ts";
import { ConsoleLogger } from "./integrations/Logger/ConsoleLogger.ts";
import {
  CLOCK_TOKEN,
  CURVE_SOURCE_TOKEN,
  LOGGER_TOKEN,
} from "./integrations/tokens.ts";
import { AuthServiceImpl } from "./services/AuthService/AuthServiceImpl.ts";
import { CurveServiceImpl } from "./services/CurveService/CurveServiceImpl.ts";
import { IngestionServiceImpl } from "./services/IngestionService/IngestionServiceImpl.ts";
import { OrderServiceImpl } from "./services/OrderService/OrderServiceImpl.ts";
import {
  AUTH_SERVICE_TOKEN,
  CURVE_SERVICE_TOKEN,
  INGESTION_SERVICE_TOKEN,
  ORDER_SERVICE_TOKEN,
  SESSION_SECRET_TOKEN,
} from "./services/tokens.ts";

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
  container.register(
    CURVE_REPOSITORY_TOKEN,
    { useClass: CurveRepositoryImpl },
    perContainer,
  );
  container.register(
    ORDER_REPOSITORY_TOKEN,
    { useClass: OrderRepositoryImpl },
    perContainer,
  );
  container.register(CLOCK_TOKEN, { useClass: SystemClock }, perContainer);
  container.register(
    CURVE_SOURCE_TOKEN,
    { useClass: TreasuryXmlSource },
    perContainer,
  );
  container.register(LOGGER_TOKEN, { useClass: ConsoleLogger }, perContainer);
  container.register(
    AUTH_SERVICE_TOKEN,
    { useClass: AuthServiceImpl },
    perContainer,
  );
  container.register(
    CURVE_SERVICE_TOKEN,
    { useClass: CurveServiceImpl },
    perContainer,
  );
  container.register(
    ORDER_SERVICE_TOKEN,
    { useClass: OrderServiceImpl },
    perContainer,
  );
  // Container-scoped, so every trigger in one process shares the instance
  // that holds the in-flight run.
  container.register(
    INGESTION_SERVICE_TOKEN,
    { useClass: IngestionServiceImpl },
    perContainer,
  );

  return container;
};
