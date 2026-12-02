import { ruleSchema, type Rule, type RuleRun, type RuleRunRequest } from "@casetrace/shared";
import { defaultWindow } from "../../rules-engine/default-window.js";
import { RunInProgressError, runRules, type RuleRunSummary } from "../../rules-engine/engine.js";
import type { AppContext } from "../../types/app-context.js";
import { HttpError } from "../../utils/http-error.js";
import { listRecentRuns, listRules } from "./rule-repository.js";

const RECENT_RUNS = 50;

// Read-only: rules are created by the seed and by the first engine run, never by a GET.
export async function getRules(ctx: AppContext): Promise<Rule[]> {
  const rows = await listRules(ctx.db);
  return rows.map((r) => ({
    id: r.id,
    code: r.code,
    name: r.name,
    typology: r.typology,
    description: r.description,
    severity: r.severity,
    enabled: r.enabled,
    version: r.version,
    params: ruleSchema.shape.params.parse(r.params),
  }));
}

// Starts a run over the requested window (or the default one); only one run can be active.
export async function startRun(
  ctx: AppContext,
  request: RuleRunRequest,
  actorId: number,
): Promise<RuleRunSummary> {
  const window =
    request.from && request.to
      ? { from: new Date(request.from), to: new Date(request.to) }
      : await defaultWindow(ctx.db);
  try {
    return await runRules(ctx.db, window, actorId);
  } catch (error) {
    if (error instanceof RunInProgressError) {
      throw new HttpError(409, "run_in_progress", error.message);
    }
    throw error;
  }
}

export async function getRecentRuns(ctx: AppContext): Promise<RuleRun[]> {
  const rows = await listRecentRuns(ctx.db, RECENT_RUNS);
  return rows.map((r) => ({
    id: r.id,
    status: r.status,
    windowStart: r.windowStart.toISOString(),
    windowEnd: r.windowEnd.toISOString(),
    alertsCreated: r.alertsCreated,
    triggeredById: r.triggeredById,
    error: r.error,
    startedAt: r.startedAt.toISOString(),
    finishedAt: r.finishedAt?.toISOString() ?? null,
  }));
}
