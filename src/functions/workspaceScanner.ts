import * as vscode from "vscode";
import * as fs from "fs";
import * as path from "path";
import {
  CloudFunctionMetadata,
  FirestoreTriggerInfo,
  FirestoreTriggerOperation,
  FunctionSourceLocation,
  FunctionTriggerKind,
} from "./types";

const MAX_SOURCE_FILES = 60;

/**
 * Strip single-line (`//`) and multi-line comments from JSONC files such as `firebase.json`.
 */
function stripJsonComments(content: string): string {
  let out = "";
  let inString = false;
  let inSingle = false;
  let inMulti = false;
  let escaped = false;

  for (let i = 0; i < content.length; i++) {
    const ch = content[i];
    const next = content[i + 1];

    if (inSingle) {
      if (ch === "\n") {
        inSingle = false;
        out += ch;
      }
      continue;
    }
    if (inMulti) {
      if (ch === "*" && next === "/") {
        inMulti = false;
        i++;
      } else if (ch === "\n") {
        out += ch;
      }
      continue;
    }
    if (inString) {
      out += ch;
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
      out += ch;
    } else if (ch === "/" && next === "/") {
      inSingle = true;
      i++;
    } else if (ch === "/" && next === "*") {
      inMulti = true;
      i++;
    } else {
      out += ch;
    }
  }
  return out;
}

/**
 * Resolve all Firebase Functions source directories from `firebase.json` (supporting multi-codebase arrays)
 * or fallback `functions/` folders across open workspace roots.
 */
function resolveFunctionsSourceDirs(): string[] {
  const folders = vscode.workspace.workspaceFolders || [];
  const dirs = new Set<string>();

  for (const folder of folders) {
    const fbJson = path.join(folder.uri.fsPath, "firebase.json");
    let foundFromConfig = false;
    if (fs.existsSync(fbJson)) {
      try {
        const parsed = JSON.parse(stripJsonComments(fs.readFileSync(fbJson, "utf8")));
        const fnConfigs = Array.isArray(parsed?.functions)
          ? parsed.functions
          : parsed?.functions
            ? [parsed.functions]
            : [];
        for (const cfg of fnConfigs) {
          if (cfg?.source && typeof cfg.source === "string") {
            const candidate = path.resolve(folder.uri.fsPath, cfg.source);
            if (fs.existsSync(candidate)) {
              dirs.add(candidate);
              foundFromConfig = true;
            }
          }
        }
      } catch {
        // Fallback below
      }
    }
    if (!foundFromConfig) {
      const defaultDir = path.join(folder.uri.fsPath, "functions");
      if (fs.existsSync(defaultDir)) {
        dirs.add(defaultDir);
      }
    }
  }

  return Array.from(dirs);
}

function collectSourceFiles(rootDirs: string[]): string[] {
  const out: string[] = [];
  const stack = [...rootDirs];
  const skip = new Set(["node_modules", "dist", "build", "lib", ".git", "venv", "__pycache__"]);

  while (stack.length > 0 && out.length < MAX_SOURCE_FILES) {
    const dir = stack.pop()!;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (out.length >= MAX_SOURCE_FILES) break;
      if (entry.isDirectory()) {
        if (!skip.has(entry.name)) {
          stack.push(path.join(dir, entry.name));
        }
      } else if (
        entry.isFile() &&
        (entry.name.endsWith(".ts") || entry.name.endsWith(".js") || entry.name.endsWith(".py")) &&
        !entry.name.endsWith(".d.ts")
      ) {
        out.push(path.join(dir, entry.name));
      }
    }
  }
  return out;
}

/**
 * Scan workspace `firebase.json` functions directories for exported v2 handlers
 * to enable 1-click "Jump to Source" and Local vs Cloud drift detection.
 */
export async function scanWorkspaceFunctions(): Promise<{
  functions: FunctionSourceLocation[];
  sourceDir?: string;
}> {
  const sourceDirs = resolveFunctionsSourceDirs();
  if (sourceDirs.length === 0) {
    return { functions: [] };
  }

  const files = collectSourceFiles(sourceDirs);
  const symbols: FunctionSourceLocation[] = [];
  const seen = new Set<string>();

  for (const filePath of files) {
    try {
      const text = fs.readFileSync(filePath, "utf8");
      const lines = text.split(/\r?\n/);

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const tsMatch = line.match(/^\s*export\s+(?:const|let|var)\s+([a-zA-Z0-9_]+)\s*=/);
        const cjsMatch = line.match(/^\s*exports\.([a-zA-Z0-9_]+)\s*=/);
        const pyMatch = line.match(/^\s*def\s+([a-zA-Z0-9_]+)\s*\(/);
        const name = tsMatch?.[1] || cjsMatch?.[1] || pyMatch?.[1];
        if (!name || seen.has(name)) {
          continue;
        }

        const snippet = lines
          .slice(Math.max(0, i - 3), Math.min(lines.length, i + 9))
          .join(" ");

        let triggerHint: FunctionTriggerKind | undefined;
        let operationHint: FirestoreTriggerOperation | undefined;
        let documentPatternHint: string | undefined;
        let scheduleHint: string | undefined;

        const fsMatch = snippet.match(
          /\b(onDocument(?:Written|Created|Updated|Deleted)(?:WithAuthContext)?|on_document_(?:written|created|updated|deleted))\s*\(\s*(?:\{[^}]*document\s*:\s*)?["'`]([^"'`]+)["'`]/
        );
        if (fsMatch) {
          triggerHint = "firestore";
          const fnCall = fsMatch[1].toLowerCase();
          operationHint = fnCall.includes("created")
            ? "CREATE"
            : fnCall.includes("updated")
              ? "UPDATE"
              : fnCall.includes("deleted")
                ? "DELETE"
                : "WRITE";
          documentPatternHint = fsMatch[2];
        } else if (/\bonCall\s*\(/.test(snippet) || /\bon_call\b/.test(snippet)) {
          triggerHint = "callable";
        } else if (/\bonRequest\s*\(/.test(snippet) || /\bon_request\b/.test(snippet)) {
          triggerHint = "https";
        } else if (/\bonSchedule\s*\(/.test(snippet) || /\bon_schedule\b/.test(snippet)) {
          triggerHint = "schedule";
          const schedMatch = snippet.match(
            /\b(?:onSchedule|on_schedule)\s*\(\s*(?:\{[^}]*schedule\s*:\s*)?["'`]([^"'`]+)["'`]/
          );
          if (schedMatch?.[1]) {
            scheduleHint = schedMatch[1];
          }
        } else if (/\bonMessagePublished\s*\(/.test(snippet)) {
          triggerHint = "pubsub";
        } else if (/\bonObject(?:Finalized|Deleted|Archived|MetadataUpdated)\s*\(/.test(snippet)) {
          triggerHint = "storage";
        } else if (/\bbeforeUser(?:Created|SignedIn)\s*\(/.test(snippet)) {
          triggerHint = "auth";
        }

        const isKnownFunctionBuilder =
          Boolean(triggerHint) ||
          /\b(?:functions\.(?:https|firestore|pubsub|storage|auth|database|analytics|remoteConfig|tasks)|onDocument|onCall|onRequest|onSchedule|onMessagePublished|onObject|beforeUser|onTaskDispatched|onCustomEventPublished|onValue|https_fn\.|firestore_fn\.|scheduler_fn\.|pubsub_fn\.)\b/.test(
            snippet
          );

        if (isKnownFunctionBuilder) {
          seen.add(name);
          symbols.push({
            filePath,
            line: i + 1,
            exportedName: name,
            triggerHint,
            documentPatternHint,
            operationHint,
            scheduleHint,
          });
        }
      }
    } catch {
      // Skip unreadable files
    }
  }

  return { functions: symbols, sourceDir: sourceDirs[0] };
}

/**
 * Convert a scanned workspace symbol into synthetic `CloudFunctionMetadata` (for Local Only or Emulator display).
 */
export function workspaceSymbolToMetadata(
  sym: FunctionSourceLocation,
  projectId: string,
  isEmulatedOnline: boolean,
  fnHost = "127.0.0.1",
  fnPort = 5001
): CloudFunctionMetadata {
  const region = "us-central1";
  const kind = sym.triggerHint || "unknown";
  let firestoreTrigger: FirestoreTriggerInfo | undefined;
  if (kind === "firestore" && sym.documentPatternHint) {
    firestoreTrigger = {
      eventType: `google.cloud.firestore.document.v1.${(sym.operationHint || "WRITE").toLowerCase()}`,
      operation: sym.operationHint || "WRITE",
      database: "(default)",
      documentPattern: sym.documentPatternHint,
      withAuthContext: false,
    };
  }

  const host = fnHost === "0.0.0.0" ? "127.0.0.1" : fnHost;
  return {
    name: `projects/${projectId}/locations/${region}/functions/${sym.exportedName}`,
    shortName: sym.exportedName,
    region,
    environment: "GEN_2",
    state: isEmulatedOnline ? "ACTIVE" : "UNKNOWN",
    entryPoint: sym.exportedName,
    uri:
      isEmulatedOnline && (kind === "https" || kind === "callable")
        ? `http://${host}:${fnPort}/${projectId}/${region}/${sym.exportedName}`
        : undefined,
    triggerKind: kind,
    triggerSummary: firestoreTrigger
      ? `${firestoreTrigger.operation} ${firestoreTrigger.documentPattern}`
      : kind === "callable"
        ? "Firebase Callable (onCall)"
        : kind === "https"
          ? "HTTPS Request (onRequest)"
          : kind === "schedule"
            ? sym.scheduleHint
              ? `Schedule: ${sym.scheduleHint}`
              : "Scheduled Trigger"
            : "Workspace Function",
    firestoreTrigger,
    sourceLocation: sym,
    syncStatus: isEmulatedOnline ? "Synced" : "Local Only",
    isEmulated: isEmulatedOnline,
  };
}
