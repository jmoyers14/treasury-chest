export interface IngestionSummary {
  /** Days the source returned, valid or not. */
  fetchedDays: number;
  /** Snapshots written for days not stored before. */
  inserted: number;
  /** Snapshots written because Treasury changed a day already stored. */
  revised: number;
}

export interface IngestionService {
  /** Fetches Treasury's curves and stores new or revised days. Overlapping calls share one run. */
  run(): Promise<IngestionSummary>;
}
