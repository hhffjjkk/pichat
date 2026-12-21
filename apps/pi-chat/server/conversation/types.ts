import type { ImageContent } from "@earendil-works/pi-ai";
import type { AgentSessionRuntime } from "@earendil-works/pi-coding-agent";
import type { MessageBehavior, RuntimeStatus } from "@shared/types";

import type { EventChannel } from "./channel";

export interface ConversationRecord {
  id: string;
  title: string;
  workspaceDir: string;
  sessionId: string;
  sessionFile: string;
  createdAt: Date;
  updatedAt: Date;
  selectedSkills: string[];
}

export interface ManagedSession {
  id: string;
  runtime: AgentSessionRuntime;
  channel: EventChannel;
  unsubscribe?: () => void;
  status: RuntimeStatus;
  error?: string;
  diagnostics: string[];
  streamMessageId?: string;
  streamThinkingId?: string;
  activeSkillNames: string[];
}

export interface UploadedFile {
  name: string;
  data: Uint8Array;
}

export interface SendMessageOptions {
  images?: ImageContent[];
  files?: UploadedFile[];
  streamingBehavior?: MessageBehavior;
}
