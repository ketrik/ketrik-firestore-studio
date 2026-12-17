import * as fs from "fs";
import * as path from "path";
import * as vscode from "vscode";
import { AppHostingYamlConfig, AppHostingYamlEnvEntry } from "./types";

function stripInlineCommentAndQuotes(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'") && trimmed.length >= 2)
  ) {
    return trimmed.slice(1, -1);
  }
  const hashIdx = trimmed.indexOf(" #");
  const unquoted = hashIdx >= 0 ? trimmed.slice(0, hashIdx).trim() : trimmed;
  if (
    (unquoted.startsWith('"') && unquoted.endsWith('"') && unquoted.length >= 2) ||
    (unquoted.startsWith("'") && unquoted.endsWith("'") && unquoted.length >= 2)
  ) {
    return unquoted.slice(1, -1);
  }
  return unquoted;
}

function parseNumberOrUndefined(raw: string): number | undefined {
  const num = Number(stripInlineCommentAndQuotes(raw));
  return Number.isFinite(num) ? num : undefined;
}

/**
 * Lightweight, dependency-free parser for Firebase App Hosting `apphosting*.yaml` files.
 * Extracts `runConfig` and `env` blocks cleanly without requiring an external YAML parser package.
 */
export function parseAppHostingYaml(content: string, filePath: string): AppHostingYamlConfig {
  const fileName = path.basename(filePath);
  const envMatch = /^apphosting\.([^.]+)\.yaml$/i.exec(fileName);
  const environmentTag = envMatch ? envMatch[1] : undefined;

  const config: AppHostingYamlConfig = {
    filePath,
    fileName,
    environmentTag,
    env: [],
  };

  const lines = content.split(/\r?\n/);
  let topSection: "runConfig" | "env" | "other" | null = null;
  let currentEnv: AppHostingYamlEnvEntry | null = null;
  let inAvailabilityList = false;

  const flushEnv = () => {
    if (currentEnv && currentEnv.variable) {
      config.env.push(currentEnv);
    }
    currentEnv = null;
    inAvailabilityList = false;
  };

  for (const rawLine of lines) {
    if (!rawLine.trim() || rawLine.trim().startsWith("#")) {
      continue;
    }

    const indent = rawLine.length - rawLine.trimStart().length;
    const trimmed = rawLine.trim();

    // Top-level key
    if (indent === 0) {
      flushEnv();
      inAvailabilityList = false;
      if (trimmed.startsWith("runConfig:")) {
        topSection = "runConfig";
        config.runConfig = config.runConfig || {};
      } else if (trimmed.startsWith("env:")) {
        topSection = "env";
      } else {
        topSection = "other";
      }
      continue;
    }

    if (topSection === "runConfig") {
      const colonIdx = trimmed.indexOf(":");
      if (colonIdx > 0) {
        const key = trimmed.slice(0, colonIdx).trim();
        const valRaw = trimmed.slice(colonIdx + 1).trim();
        config.runConfig = config.runConfig || {};
        if (key === "cpu") config.runConfig.cpu = parseNumberOrUndefined(valRaw);
        else if (key === "memoryMiB") config.runConfig.memoryMiB = parseNumberOrUndefined(valRaw);
        else if (key === "concurrency") config.runConfig.concurrency = parseNumberOrUndefined(valRaw);
        else if (key === "minInstances") config.runConfig.minInstances = parseNumberOrUndefined(valRaw);
        else if (key === "maxInstances") config.runConfig.maxInstances = parseNumberOrUndefined(valRaw);
      }
      continue;
    }

    if (topSection === "env") {
      if (trimmed.startsWith("- ") && indent <= 4) {
        const rest = trimmed.slice(2).trim();
        if (rest.startsWith("variable:") || !inAvailabilityList) {
          flushEnv();
          currentEnv = { variable: "" };
          const colonIdx = rest.indexOf(":");
          if (colonIdx > 0) {
            const k = rest.slice(0, colonIdx).trim();
            const v = stripInlineCommentAndQuotes(rest.slice(colonIdx + 1));
            if (k === "variable") currentEnv.variable = v;
            else if (k === "value") currentEnv.value = v;
            else if (k === "secret") currentEnv.secret = v;
          }
          continue;
        }
      }

      if (inAvailabilityList && trimmed.startsWith("- ")) {
        if (currentEnv) {
          currentEnv.availability = currentEnv.availability || [];
          currentEnv.availability.push(stripInlineCommentAndQuotes(trimmed.slice(2)));
        }
        continue;
      }

      if (currentEnv) {
        inAvailabilityList = false;
        const colonIdx = trimmed.indexOf(":");
        if (colonIdx > 0) {
          const k = trimmed.slice(0, colonIdx).trim();
          const rawVal = trimmed.slice(colonIdx + 1).trim();
          if (k === "variable") {
            currentEnv.variable = stripInlineCommentAndQuotes(rawVal);
          } else if (k === "value") {
            currentEnv.value = stripInlineCommentAndQuotes(rawVal);
          } else if (k === "secret") {
            currentEnv.secret = stripInlineCommentAndQuotes(rawVal);
          } else if (k === "availability") {
            if (rawVal.startsWith("[") && rawVal.endsWith("]")) {
              currentEnv.availability = rawVal
                .slice(1, -1)
                .split(",")
                .map((s) => stripInlineCommentAndQuotes(s))
                .filter(Boolean);
            } else {
              currentEnv.availability = [];
              inAvailabilityList = true;
            }
          }
        }
      }
    }
  }

  flushEnv();
  return config;
}

/**
 * Scan open workspace folders for `apphosting.yaml` and `apphosting.*.yaml` configs.
 */
export async function scanWorkspaceAppHostingConfigs(): Promise<AppHostingYamlConfig[]> {
  if (!vscode.workspace.workspaceFolders || vscode.workspace.workspaceFolders.length === 0) {
    return [];
  }

  try {
    const uris = await vscode.workspace.findFiles(
      "**/apphosting*.yaml",
      "**/{node_modules,.git,dist,.next,.firebase}/**",
      20
    );
    const configs: AppHostingYamlConfig[] = [];
    for (const uri of uris) {
      const base = path.basename(uri.fsPath).toLowerCase();
      if (base !== "apphosting.yaml" && !/^apphosting\.[a-z0-9_-]+\.yaml$/i.test(base)) {
        continue;
      }
      try {
        const raw = await fs.promises.readFile(uri.fsPath, "utf8");
        configs.push(parseAppHostingYaml(raw, uri.fsPath));
      } catch {
        // Ignore unreadable file
      }
    }
    return configs.sort((a, b) => a.filePath.localeCompare(b.filePath));
  } catch {
    return [];
  }
}
