import fs from "node:fs/promises";

export async function readText(filePath) {
  return fs.readFile(filePath, "utf8");
}

export function toAbsoluteReportPath(outputPath) {
  return outputPath;
}
