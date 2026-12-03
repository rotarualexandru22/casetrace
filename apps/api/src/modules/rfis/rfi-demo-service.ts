import type { SimulateReplyRequest } from "@casetrace/shared";
import type { AppContext } from "../../types/app-context.js";
import { HttpError } from "../../utils/http-error.js";
import { DEMO_REPLIES } from "./demo-replies.js";
import { changeRfi, saveRfi, type RfiTarget } from "./rfi-change.js";
import { fastForwarded } from "./rfi-policy.js";

// Demo control: records a prepared reply as if the customer had answered.
export function simulateReply(ctx: AppContext, target: RfiTarget, { reply }: SimulateReplyRequest) {
  return changeRfi(ctx, target, async (context) => {
    if (context.stage === "reply_received") {
      throw new HttpError(409, "reply_exists", "A reply is already recorded.");
    }
    await saveRfi(context, target.userId, "case.rfi_reply_simulated", {
      response: DEMO_REPLIES[reply],
      respondedAt: context.now,
      responseSimulated: true,
    });
  });
}

// Demo control: ages the RFI until its next step is due, without touching the case SLA.
export function fastForwardRfi(ctx: AppContext, target: RfiTarget) {
  return changeRfi(ctx, target, async (context) => {
    if (context.stage !== "waiting") {
      throw new HttpError(409, "step_pending", "Complete the step that is already due first.");
    }
    const aged = fastForwarded(context.rfi, context.now);
    await saveRfi(context, target.userId, "case.rfi_fast_forwarded", aged);
  });
}
