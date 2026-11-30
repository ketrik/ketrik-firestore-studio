import { ConnectionManager, FirestoreConnectionConfig } from "../connections/ConnectionManager";
import { EmulatorService } from "../emulator/EmulatorService";
import { probePort } from "../emulator/portUtils";
import { parseFirestoreEventTrigger } from "./triggerMatcher";
import {
  CloudFunctionMetadata,
  FirestoreTriggerInfo,
  FunctionsDiscoveryResult,
  FunctionSourceLocation,
  FunctionTriggerKind,
} from "./types";
import { workspaceSymbolToMetadata } from "./workspaceScanner";

/**
 * Discover active Firebase Functions running in the Local Emulator Suite
 * (via Emulator Hub metadata endpoints + workspace source handler fallback).
 */
export async function discoverEmulatorFunctions(
  conn: FirestoreConnectionConfig,
  workspaceSymbols: FunctionSourceLocation[],
  sourceDir?: string
): Promise<FunctionsDiscoveryResult> {
  const projectId = ConnectionManager.getInstance().getEffectiveProjectId(conn) || "demo-project";
  const emuCfg = await EmulatorService.getInstance().getPrimaryConfig();
  const fnHost = emuCfg?.functionsHost || "127.0.0.1";
  const fnPort = emuCfg?.functionsPort || 5001;
  const hubPort = emuCfg?.hubPort || 4400;
  const normalizedHost = fnHost === "0.0.0.0" ? "127.0.0.1" : fnHost;

  const isFnUp = await probePort(fnHost, fnPort, 800);
  const discoveredFromHub: CloudFunctionMetadata[] = [];

  if (isFnUp) {
    try {
      const res = await fetch(`http://${normalizedHost}:${hubPort}/emulators`, {
        signal: AbortSignal.timeout(1200),
      });
      if (res.ok) {
        const backendsRes = await fetch(
          `http://${normalizedHost}:${hubPort}/functions/backends`,
          { signal: AbortSignal.timeout(1200) }
        ).catch(() => null);
        if (backendsRes && backendsRes.ok) {
          const bData: any = await backendsRes.json().catch(() => null);
          const backends: any[] = Array.isArray(bData?.backends)
            ? bData.backends
            : Array.isArray(bData)
              ? bData
              : [];
          for (const b of backends) {
            const endpoints = b?.endpoints || {};
            for (const [id, ep] of Object.entries<any>(endpoints)) {
              const region = Array.isArray(ep.region) ? ep.region[0] : ep.region || "us-central1";
              const isFirestore = Boolean(ep.eventTrigger?.eventType?.includes("firestore"));
              const isHttps = Boolean(ep.httpsTrigger !== undefined);
              const isCallable = Boolean(ep.callableTrigger !== undefined);
              const triggerKind: FunctionTriggerKind = isCallable
                ? "callable"
                : isHttps
                  ? "https"
                  : isFirestore
                    ? "firestore"
                    : ep.scheduleTrigger
                      ? "schedule"
                      : "eventarc";

              let firestoreTrigger: FirestoreTriggerInfo | undefined;
              if (isFirestore && ep.eventTrigger) {
                firestoreTrigger = parseFirestoreEventTrigger(ep.eventTrigger);
              }

              discoveredFromHub.push({
                name: `projects/${projectId}/locations/${region}/functions/${id}`,
                shortName: id,
                region,
                environment: ep.platform === "gcfv1" ? "GEN_1" : "GEN_2",
                state: "ACTIVE",
                runtime: b?.runtime || "nodejs",
                entryPoint: ep.entryPoint || id,
                uri:
                  isHttps || isCallable
                    ? `http://${normalizedHost}:${fnPort}/${projectId}/${region}/${id}`
                    : undefined,
                triggerKind,
                triggerSummary: firestoreTrigger
                  ? `${firestoreTrigger.operation} ${firestoreTrigger.documentPattern}`
                  : triggerKind.toUpperCase(),
                firestoreTrigger,
                eventTriggerRaw: ep.eventTrigger,
                syncStatus: "Synced",
                isEmulated: true,
              });
            }
          }
        }
      }
    } catch {
      // Hub introspection unavailable; fall back to workspace symbols
    }
  }

  const symbolMap = new Map<string, FunctionSourceLocation>();
  for (const s of workspaceSymbols) {
    symbolMap.set(s.exportedName, s);
  }

  if (discoveredFromHub.length > 0) {
    const seen = new Set<string>();
    for (const fn of discoveredFromHub) {
      const sym = symbolMap.get(fn.shortName);
      if (sym) {
        fn.sourceLocation = sym;
        seen.add(sym.exportedName);
      }
    }
    const localOnly = workspaceSymbols
      .filter((s) => !seen.has(s.exportedName))
      .map((s) => workspaceSymbolToMetadata(s, projectId, isFnUp, fnHost, fnPort));
    return { functions: discoveredFromHub, localOnlyFunctions: localOnly, sourceDir };
  }

  const functions = workspaceSymbols.map((s) =>
    workspaceSymbolToMetadata(s, projectId, isFnUp, fnHost, fnPort)
  );
  return {
    functions: isFnUp ? functions : [],
    localOnlyFunctions: isFnUp ? [] : functions,
    sourceDir,
  };
}
