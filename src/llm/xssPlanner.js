import { defaultPayloadIds, PAYLOAD_LIBRARY } from "../utils/payloads.js";

function fallbackPlan({ pageSummary, forcedParams, maxPayloads, includeHash }) {
  const discoveredParams = new Set(pageSummary.queryParams.map((item) => item.name));
  for (const param of forcedParams) {
    discoveredParams.add(param);
  }

  return {
    mode: "heuristic",
    rationale: [
      "No AI provider configured, using heuristic payload ordering.",
      "Prioritizing existing query parameters, discovered text fields, and optional hash testing.",
    ],
    payloadIds: defaultPayloadIds(maxPayloads),
    urlParams: [...discoveredParams],
    formTargets: pageSummary.forms.map((form) => ({
      formIndex: form.formIndex,
      fieldIndexes: form.fields.filter((field) => field.testable).map((field) => field.fieldIndex),
    })),
    includeHash,
  };
}

export async function planXssAttack({
  client,
  skillContent,
  pageSummary,
  forcedParams,
  maxPayloads,
  includeHash,
}) {
  if (!client?.isConfigured()) {
    return fallbackPlan({ pageSummary, forcedParams, maxPayloads, includeHash });
  }

  const systemPrompt = `You are an application security specialist. Return strict JSON only.`;
  const userPrompt = `Use the XSS skill and page summary to choose the smallest high-signal test plan.

Skill:\n${skillContent}\n
Payloads:\n${JSON.stringify(PAYLOAD_LIBRARY.map((item) => ({ id: item.id, label: item.label, contexts: item.contexts })), null, 2)}\n
Page summary:\n${JSON.stringify(pageSummary, null, 2)}\n
Forced URL params:\n${JSON.stringify(forcedParams)}\n
Return JSON with this shape:
{
  "rationale": ["..."],
  "payloadIds": ["svg-onload"],
  "urlParams": ["q"],
  "formTargets": [{"formIndex": 0, "fieldIndexes": [0, 1]}],
  "includeHash": true
}

Rules:
- choose at most ${maxPayloads} payloadIds
- include only payload ids from the provided list
- focus on fields likely to render user input back into HTML or DOM
- prefer confidence and signal quality over broad brute force`;

  try {
    const result = await client.createJsonCompletion({
      systemPrompt,
      userPrompt,
      temperature: 0.1,
    });

    return {
      mode: "ai",
      rationale: Array.isArray(result.rationale) ? result.rationale : [],
      payloadIds: Array.isArray(result.payloadIds) && result.payloadIds.length > 0
        ? result.payloadIds.slice(0, maxPayloads)
        : defaultPayloadIds(maxPayloads),
      urlParams: Array.isArray(result.urlParams) ? result.urlParams : [],
      formTargets: Array.isArray(result.formTargets) ? result.formTargets : [],
      includeHash: Boolean(result.includeHash ?? includeHash),
    };
  } catch (error) {
    return {
      ...fallbackPlan({ pageSummary, forcedParams, maxPayloads, includeHash }),
      mode: "heuristic-fallback",
      rationale: [
        `AI planning failed: ${error.message}`,
        "Falling back to heuristic payload ordering.",
      ],
    };
  }
}
