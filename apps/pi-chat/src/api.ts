import type {
  BootstrapData,
  ConversationConfig,
  ConversationConfigUpdate,
  ConversationDetail,
  ConversationExportFormat,
  ConversationSnapshot,
  ConversationSummary,
  CreateConversationResponse,
  MessageBehavior,
  StreamEvent,
} from "@shared/types";

export interface SendMessageOptions {
  behavior?: MessageBehavior;
  attachments?: File[];
  skills?: string[];
}

async function readResponse<T>(request: Promise<Response>): Promise<T> {
  const response = await request;
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as {
      error?: string;
    };
    throw new Error(body.error ?? response.status + " " + response.statusText);
  }
  return (await response.json()) as T;
}

export function createConversation(): Promise<CreateConversationResponse> {
  return readResponse(fetch("/api/conversation", { method: "POST" }));
}

export function getBootstrap(): Promise<BootstrapData> {
  return readResponse(fetch("/api/system/bootstrap"));
}

export function sendMessage(
  id: string,
  text: string,
  options?: SendMessageOptions,
): Promise<unknown> {
  const form = new FormData();
  form.set("text", text);
  if (options?.behavior) {
    form.set("behavior", options.behavior);
  }
  if (options?.skills !== undefined) {
    form.set("skills", JSON.stringify(options.skills));
  }
  for (const file of options?.attachments ?? []) {
    form.append("attachments", file, file.name);
  }
  return readResponse(
    fetch("/api/conversation/" + encodeURIComponent(id) + "/messages", {
      method: "POST",
      body: form,
    }),
  );
}

export function getConversation(id: string): Promise<ConversationSnapshot> {
  return readResponse(fetch("/api/conversation/" + encodeURIComponent(id)));
}

export function connectEvents(
  id: string,
  onEvent: (event: StreamEvent) => void,
  onError: () => void,
  onOpen?: () => void,
  after = 0,
): EventSource {
  const query = new URLSearchParams({ after: String(after) });
  const source = new EventSource(
    "/api/conversation/" + encodeURIComponent(id) + "/stream?" + query,
  );
  source.onmessage = (message) => {
    try {
      onEvent(JSON.parse(message.data) as StreamEvent);
    } catch {
      onError();
    }
  };
  source.onerror = onError;
  source.onopen = () => onOpen?.();
  return source;
}

export function listConversations(): Promise<ConversationSummary[]> {
  return readResponse(fetch("/api/conversation"));
}

export function deleteConversation(id: string): Promise<{ deleted: true }> {
  return readResponse(
    fetch("/api/conversation/" + encodeURIComponent(id), {
      method: "DELETE",
    }),
  );
}

export function renameConversation(id: string, title: string): Promise<ConversationSummary> {
  return readResponse(
    fetch("/api/conversation/" + encodeURIComponent(id), {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title }),
    }),
  );
}

export function abortConversation(id: string): Promise<{ aborted: true }> {
  return readResponse(
    fetch("/api/conversation/" + encodeURIComponent(id) + "/abort", {
      method: "POST",
    }),
  );
}

export function getConversationConfig(id: string): Promise<ConversationConfig> {
  return readResponse(fetch("/api/conversation/" + encodeURIComponent(id) + "/config"));
}

export function updateConversationConfig(
  id: string,
  update: ConversationConfigUpdate,
): Promise<ConversationConfig> {
  return readResponse(
    fetch("/api/conversation/" + encodeURIComponent(id) + "/config", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(update),
    }),
  );
}

export function getConversationDetail(id: string): Promise<ConversationDetail> {
  return readResponse(fetch("/api/conversation/" + encodeURIComponent(id) + "/detail"));
}

export function compactConversation(id: string): Promise<ConversationDetail> {
  return readResponse(
    fetch("/api/conversation/" + encodeURIComponent(id) + "/compact", {
      method: "POST",
    }),
  );
}

export function getConversationEvents(id: string, limit = 100): Promise<StreamEvent[]> {
  const query = new URLSearchParams({ limit: String(limit) });
  return readResponse(
    fetch("/api/conversation/" + encodeURIComponent(id) + "/events?" + query.toString()),
  );
}

export function getConversationExportUrl(id: string, format: ConversationExportFormat): string {
  return "/api/conversation/" + encodeURIComponent(id) + "/export?format=" + format;
}
