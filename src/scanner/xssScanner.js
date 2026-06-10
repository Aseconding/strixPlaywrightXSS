import { getPayloadDefinitionsByIds } from "../utils/payloads.js";

function buildMarker(payloadId, attackSurface, index) {
  return `strix-${payloadId}-${attackSurface}-${index}-${Date.now()}`;
}

export class XssScanner {
  constructor({ browserSession }) {
    this.browserSession = browserSession;
  }

  async scan({ targetUrl, plan }) {
    const payloadDefinitions = getPayloadDefinitionsByIds(plan.payloadIds);
    const findings = [];

    for (const [index, payloadDefinition] of payloadDefinitions.entries()) {
      for (const paramName of plan.urlParams) {
        const payload = payloadDefinition.build(buildMarker(payloadDefinition.id, `url-${paramName}`, index));
        const observation = await this.browserSession.testUrlParameter(targetUrl, paramName, payload);
        if (observation.triggered) {
          findings.push({
            severity: "high",
            surface: "url-param",
            injectionPoint: paramName,
            payloadId: payload.id,
            payload: payload.payload,
            evidence: observation,
          });
        }
      }

      if (plan.includeHash) {
        const payload = payloadDefinition.build(buildMarker(payloadDefinition.id, "hash", index));
        const observation = await this.browserSession.testHash(targetUrl, payload);
        if (observation.triggered) {
          findings.push({
            severity: "high",
            surface: "location-hash",
            injectionPoint: "hash",
            payloadId: payload.id,
            payload: payload.payload,
            evidence: observation,
          });
        }
      }

      for (const formTarget of plan.formTargets) {
        for (const fieldIndex of formTarget.fieldIndexes || []) {
          const payload = payloadDefinition.build(buildMarker(payloadDefinition.id, `form-${formTarget.formIndex}-${fieldIndex}`, index));
          const observation = await this.browserSession.testFormField(
            targetUrl,
            formTarget.formIndex,
            fieldIndex,
            payload,
          ).catch((error) => ({
            triggered: false,
            error: error.message,
          }));

          if (observation.triggered) {
            findings.push({
              severity: "high",
              surface: "form-field",
              injectionPoint: `form[${formTarget.formIndex}].field[${fieldIndex}]`,
              payloadId: payload.id,
              payload: payload.payload,
              evidence: observation,
            });
          }
        }
      }
    }

    return findings;
  }
}
