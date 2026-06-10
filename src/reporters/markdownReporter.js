export function renderMarkdownReport({ targetUrl, pageSummary, plan, findings }) {
  const lines = [
    "# XSS Scan Report",
    "",
    `- Target: ${targetUrl}`,
    `- Planning mode: ${plan.mode}`,
    `- Tested payloads: ${plan.payloadIds.join(", ") || "none"}`,
    `- URL params tested: ${plan.urlParams.join(", ") || "none"}`,
    `- Forms discovered: ${pageSummary.forms.length}`,
    `- Findings: ${findings.length}`,
    "",
    "## Planning Notes",
    "",
    ...(plan.rationale.length > 0 ? plan.rationale.map((item) => `- ${item}`) : ["- No planning notes."]),
    "",
    "## Findings",
    "",
  ];

  if (findings.length === 0) {
    lines.push("- No payload achieved confirmed execution in the tested flows.");
    return lines.join("\n");
  }

  for (const [index, finding] of findings.entries()) {
    lines.push(`### Finding ${index + 1}`);
    lines.push("");
    lines.push(`- Surface: ${finding.surface}`);
    lines.push(`- Injection point: ${finding.injectionPoint}`);
    lines.push(`- Payload ID: ${finding.payloadId}`);
    lines.push(`- Payload: \`${finding.payload}\``);
    lines.push(`- Final URL: ${finding.evidence.finalUrl || "unknown"}`);
    lines.push(`- Runtime signals: ${JSON.stringify(finding.evidence.matchedSignals || [])}`);
    lines.push(`- Dialogs: ${JSON.stringify(finding.evidence.dialogMessages || [])}`);
    lines.push(`- Console: ${JSON.stringify(finding.evidence.consoleMessages || [])}`);
    lines.push("");
  }

  return lines.join("\n");
}
