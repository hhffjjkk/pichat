import type {
  ChatImage,
  ChatMessage,
  ConversationConfigUpdate,
  MessageListItem,
  RuntimeStatus,
} from "@shared/types";
import { useRef, useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";

import {
  abortConversation,
  connectEvents,
  createConversation,
  getConversation,
  sendMessage,
  updateConversationConfig,
  type SendMessageOptions,
} from "@/api";
import { conversationReducer } from "@/state";

interface PendingSend {
  conversationId: string;
  text: string;
  message: ChatMessage;
  options?: SendMessageOptions;
}

async function fileToChatImage(file: File): Promise<ChatImage> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error ?? new Error("Failed to read image"));
    reader.readAsDataURL(file);
  });
  const commaIndex = dataUrl.indexOf(",");
  return {
    type: "image",
    mimeType: file.type,
    data: commaIndex >= 0 ? dataUrl.slice(commaIndex + 1) : "",
  };
}

interface ConversationItemsState {
  conversationId?: string;
  items: MessageListItem[];
}

export function useConversationStream(conversationId?: string) {
  const navigate = useNavigate();
  const [messageState, setMessageState] = useState<ConversationItemsState>({
    items: [],
  });
  const [historyState, setHistoryState] = useState<ConversationItemsState>({
    items: [],
  });
  const [errorState, setErrorState] = useState<{
    conversationId?: string;
    message: string;
  }>({ message: "" });
  const [loading, setLoading] = useState(false);
  const [statusState, setStatusState] = useState<{
    conversationId?: string;
    status: RuntimeStatus;
  }>({ status: "cold" });
  const [skillState, setSkillState] = useState<{
    conversationId?: string;
    skills: string[];
  }>({ skills: [] });
  const pendingSend = useRef<PendingSend | null>(null);

  const messageItems = [
    ...(historyState.conversationId === conversationId ? historyState.items : []),
    ...(messageState.conversationId === conversationId ? messageState.items : []),
  ];

  useEffect(() => {
    if (!conversationId) return;

    let disposed = false;
    let eventSource: EventSource | undefined;

    (async () => {
      const conversation = await getConversation(conversationId);
      if (disposed) return;

      setHistoryState({
        conversationId,
        items: conversation.messageList,
      });
      setStatusState({ conversationId, status: conversation.status });
      const pending = pendingSend.current;
      const initialSkills =
        pending && pending.conversationId === conversationId && pending.options?.skills
          ? pending.options.skills
          : (conversation.activeSkillNames ?? []);
      setSkillState({ conversationId, skills: initialSkills });
      eventSource = connectEvents(
        conversationId,
        (event) => {
          if (disposed) return;
          if (event.type === "runtime.status") {
            const { status } = event.payload as { status: RuntimeStatus };
            setStatusState({ conversationId, status });
          }
          setMessageState((current) => {
            return {
              conversationId,
              items: conversationReducer(
                current.conversationId === conversationId ? current.items : [],
                {
                  type: "event",
                  event,
                },
              ),
            };
          });
        },
        () => {
          if (disposed) return;
          setErrorState({
            conversationId,
            message: "Connection error",
          });
        },
        () => {
          if (disposed) return;
          // Handle connection open event
          const pending = pendingSend.current;
          if (!pending || pending.conversationId !== conversationId) return;
          pendingSend.current = null;

          setMessageState((current) => ({
            conversationId,
            items: conversationReducer(
              current.conversationId === conversationId ? current.items : [],
              { type: "optimistic-user", message: pending.message },
            ),
          }));

          send(conversationId, pending.text, pending.options);
        },
        conversation.stream.lastEventId,
      );
    })();

    return () => {
      disposed = true;
      eventSource?.close();
    };
  }, [conversationId]);

  async function send(conversationId: string, text: string, options?: SendMessageOptions) {
    setLoading(true);
    setErrorState({
      conversationId,
      message: "",
    });

    try {
      await sendMessage(conversationId, text, options);
    } catch (error) {
      setErrorState({
        conversationId,
        message: (error as Error)?.message || "Unknown error",
      });
    } finally {
      setLoading(false);
    }
  }

  async function submit(
    value: string,
    initialConfig?: ConversationConfigUpdate,
    options?: SendMessageOptions,
  ) {
    const text = value.trim();
    const attachments = options?.attachments ?? [];
    if ((!text && attachments.length === 0) || loading) return;

    const images: ChatImage[] = [];
    for (const file of attachments) {
      if (!file.type.startsWith("image/")) continue;
      try {
        images.push(await fileToChatImage(file));
      } catch {
        // Preview failure should not block sending the attachment.
      }
    }

    const message: ChatMessage = {
      id: "pending-" + Date.now(),
      role: "user",
      text,
      images,
      timestamp: Date.now(),
      pending: true,
    };
    if (!conversationId) {
      setLoading(true);
      setErrorState({
        message: "",
      });
      try {
        const created = await createConversation();
        const conversationId = created.conversation.id;
        if (initialConfig?.model || initialConfig?.thinkingLevel !== undefined) {
          await updateConversationConfig(conversationId, initialConfig);
        }
        pendingSend.current = {
          conversationId,
          text,
          message,
          options,
        };
        navigate(`/conversation/${conversationId}`);
      } catch (error) {
        setErrorState({
          message: (error as Error)?.message || "Unknown error",
        });
      } finally {
        setLoading(false);
      }

      return;
    }

    setMessageState((current) => ({
      conversationId,
      items: conversationReducer(current.conversationId === conversationId ? current.items : [], {
        type: "optimistic-user",
        message,
      }),
    }));

    await send(conversationId, text, options);
  }
  const status = statusState.conversationId === conversationId ? statusState.status : "cold";
  const error = errorState.conversationId === conversationId ? errorState.message : "";
  const activeSkillNames =
    skillState.conversationId === conversationId ? skillState.skills : undefined;

  async function abort() {
    if (!conversationId) return;
    setErrorState({ conversationId, message: "" });
    try {
      await abortConversation(conversationId);
    } catch (error) {
      setErrorState({
        conversationId,
        message: (error as Error)?.message || "Unknown error",
      });
    }
  }
  return { messageItems, loading, error, send: submit, status, abort, activeSkillNames };
}
