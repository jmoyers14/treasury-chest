import { inject, injectable } from "tsyringe";
import type {
  Curve,
  CurveRepository,
} from "../../data-access/repositories/CurveRepository/CurveRepository.ts";
import { CURVE_REPOSITORY_TOKEN } from "../../data-access/tokens.ts";
import type { CurveService } from "./CurveService.ts";

@injectable()
export class CurveServiceImpl implements CurveService {
  constructor(
    @inject(CURVE_REPOSITORY_TOKEN)
    private readonly curveRepository: CurveRepository,
  ) {}

  latest(): Curve | null {
    return this.curveRepository.latest();
  }

  onOrBefore(date: string): Curve | null {
    return this.curveRepository.onOrBefore(date);
  }
}
