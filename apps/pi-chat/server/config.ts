import { mkdir } from "node:fs/promises";
import { join, resolve, relative, isAbsolute } from "node:path";

import { getAgentDir } from "@earendil-works/pi-coding-agent";
/*
$HOME/.pi/agent/pi-chat
├── app-settings.json
├── exports
├── records
│   ├── 02583c3c-3baa-4285-917f-5218412322c2.json
├── sessions
│   ├── 2026-08-26T00-38-47-651Z_02583c3c-3baa-4285-917f-5218412322c2.jsonl
└── workspaces
    ├── 02583c3c-3baa-4285-917f-5218412322c2
    └── README.md
*/
export interface GlobalConfig {
  rootDir: string;
  recordsDir: string;
  sessionsDir: string;
  workspacesDir: string;
  exportsDir: string;
  mcpConfigPath: string;
  skillsDir: string;
}

export const ENV_MODEL_PROVIDER_ID = "aliyun-maas";

export interface EnvModelConfig {
  providerId: string;
  baseUrl: string;
  apiKey: string;
  defaultModelId: string;
  modelIds: string[];
}

export function getEnvModelConfig(): EnvModelConfig | undefined {
  const baseUrl = process.env.PI_CHAT_BASE_URL?.trim() ?? "";
  const apiKey = process.env.PI_CHAT_API_KEY?.trim() ?? "";
  const defaultModelId = process.env.PI_CHAT_MODEL_ID?.trim() ?? "";
  const modelIdsRaw = process.env.PI_CHAT_MODEL_IDS?.trim() ?? "";
  if (!baseUrl && !apiKey && !defaultModelId && !modelIdsRaw) return undefined;
  if (!baseUrl || !apiKey || !defaultModelId) {
    throw new Error(
      "PI_CHAT_BASE_URL, PI_CHAT_API_KEY and PI_CHAT_MODEL_ID must be configured together.",
    );
  }
  const modelIds = modelIdsRaw
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  if (!modelIds.includes(defaultModelId)) modelIds.unshift(defaultModelId);
  return {
    providerId: ENV_MODEL_PROVIDER_ID,
    baseUrl,
    apiKey,
    defaultModelId,
    modelIds: [...new Set(modelIds)],
  };
}

export function getGlobalConfig(rootDir = process.env.PI_CHAT_ROOT_DIR): GlobalConfig {
  const resolvedRootDir = rootDir ?? join(getAgentDir(), "pi-chat");
  return {
    rootDir: resolvedRootDir,
    recordsDir: join(resolvedRootDir, "records"),
    sessionsDir: join(resolvedRootDir, "sessions"),
    workspacesDir: join(resolvedRootDir, "workspaces"),
    exportsDir: join(resolvedRootDir, "exports"),
    mcpConfigPath: join(resolvedRootDir, ".mcp.json"),
    skillsDir: join(resolvedRootDir, "skills"),
  };
}

export async function ensureDir(paths: string[]) {
  return Promise.all(paths.map((path) => mkdir(path, { recursive: true })));
}

export function assertInside(parentDir: string, candidateDir: string) {
  const safeRootDir = resolve(parentDir);
  const safeCandidateDir = resolve(candidateDir);
  const child = relative(safeRootDir, safeCandidateDir);
  if (
    !child ||
    child == "" || // candidateDir equals rootDir
    child.startsWith("..") || // candicateDir is outside rootDir
    isAbsolute(child) // absolute path is not allowed
  ) {
    throw new Error(`Directory ${candidateDir} is not inside ${parentDir}`);
  }
  return safeCandidateDir;
}
