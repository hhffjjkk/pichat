import { Composer } from "@components/Composer";
import { ConversationSidebar } from "@components/ConversationSidebar";
import { EmptyConversation } from "@components/EmptyConversation";
import { LoadingIndicator } from "@components/LoadingIndicator";
import { MessageItem } from "@components/MessageItem";
import { SessionDetailPanel } from "@components/SessionDetailPanel";
import { Button } from "@components/ui/button";
import { useConversationStream } from "@hooks/useConversationStream";
import type {
  BootstrapData,
  ConversationConfig,
  ConversationConfigUpdate,
  ConversationSummary,
  ThinkingLevel,
} from "@shared/types";
import { Menu, PanelLeftOpen, PanelRight } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import {
  createConversation,
  deleteConversation,
  getBootstrap,
  getConversationConfig,
  listConversations,
  renameConversation,
  updateConversationConfig,
  type SendMessageOptions,
} from "@/api";

import "./App.css";

export default function App() {
  const { conversationId } = useParams<{ conversationId: string }>();
  const navigate = useNavigate();
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [configState, setConfigState] = useState<{
    conversationId: string;
    config: ConversationConfig;
  }>();
  const [bootstrap, setBootstrap] = useState<BootstrapData>({ models: [], skills: [] });
  const [draftConfig, setDraftConfig] = useState<ConversationConfigUpdate>({});
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [skillDraft, setSkillDraft] = useState<{
    conversationId?: string;
    skills: string[];
  }>();
  const messageBottomRef = useRef<HTMLDivElement>(null);
  const autoFollowRef = useRef(true);
  const lastScrollYRef = useRef(0);
  const wasGeneratingRef = useRef(false);
  const [showScrollButton, setShowScrollButton] = useState(false);
  const {
    messageItems,
    loading,
    error: connectionError,
    status,
    send,
    abort,
    activeSkillNames,
  } = useConversationStream(conversationId);
  const selectedSkills =
    skillDraft && skillDraft.conversationId === conversationId
      ? skillDraft.skills
      : (activeSkillNames ?? []);
  const setSelectedSkills = (skills: string[]) => {
    setSkillDraft({ conversationId, skills });
  };
  const [input, setInput] = useState("");
  const busy = status === "running" || status === "stopping" || status === "compacting";
  const streamedContentLength = messageItems.reduce((total, item) => {
    if (item.kind === "message") return total + item.message.text.length;
    if (item.kind === "thinking") return total + item.thinking.text.length;
    return total;
  }, 0);

  useLayoutEffect(() => {
    window.scrollTo(0, 0);
    autoFollowRef.current = true;
    lastScrollYRef.current = 0;
  }, [conversationId]);

  useEffect(() => {
    if (!conversationId) return;

    (async () => {
      const conversationConfig = await getConversationConfig(conversationId);
      setConfigState({
        conversationId,
        config: conversationConfig,
      });
    })();
  }, [conversationId]);

  useEffect(() => {
    (async () => {
      const bootstrapData = await getBootstrap();
      setBootstrap(bootstrapData);
    })();
  }, []);

  useEffect(() => {
    (async () => {
      const conversationList = await listConversations();
      setConversations(conversationList);
    })();
  }, [conversationId]);

  useEffect(() => {
    const onScroll = () => {
      const scrollY = window.scrollY;
      lastScrollYRef.current = scrollY;
      const distanceFromBottom =
        document.documentElement.scrollHeight - window.innerHeight - scrollY;
      autoFollowRef.current = distanceFromBottom <= 4;
      setShowScrollButton((prev) =>
        prev === distanceFromBottom > 120 ? prev : distanceFromBottom > 120,
      );
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useLayoutEffect(() => {
    const generating = loading || busy;
    if (!generating && !wasGeneratingRef.current) return;
    wasGeneratingRef.current = generating;
    if (!autoFollowRef.current) return;
    messageBottomRef.current?.scrollIntoView({ block: "end" });
  }, [busy, loading, messageItems.length, streamedContentLength]);

  const submit = (
    value = input,
    skills: string[] = selectedSkills,
    options?: SendMessageOptions,
  ) => {
    const text = value.trim();
    const attachments = options?.attachments ?? [];
    if (!text && attachments.length === 0) return;
    autoFollowRef.current = true;
    setInput("");
    send(text, conversationId ? undefined : draftConfig, {
      attachments,
      behavior: options?.behavior,
      skills,
    });
  };

  const startNew = async () => {
    const created = await createConversation();
    navigate("/conversation/" + created.conversation.id);
  };

  const changeModel = async (value: string) => {
    // value => ${provider_id}/${model_id}
    const separator = value.indexOf("/");
    if (separator < 1) return;
    const model = {
      provider: value.slice(0, separator),
      id: value.slice(separator + 1),
    };
    if (!conversationId) {
      const thinkingLevels =
        bootstrap.models.find((item) => item.provider === model.provider && item.id === model.id)
          ?.thinkingLevels ?? [];
      setDraftConfig((current) => ({
        model,
        thinkingLevel:
          current.thinkingLevel && thinkingLevels.includes(current.thinkingLevel)
            ? current.thinkingLevel
            : thinkingLevels.includes("medium")
              ? "medium"
              : thinkingLevels[0],
      }));
      return;
    }
    const id = conversationId;
    const config = await updateConversationConfig(id, {
      model,
    });
    setConfigState((current) => {
      return current?.conversationId === id ? { conversationId: id, config } : current;
    });
  };

  const changeThinking = async (level: ThinkingLevel) => {
    if (!conversationId) {
      setDraftConfig((current) => ({ ...current, thinkingLevel: level }));
      return;
    }
    const id = conversationId;
    const config = await updateConversationConfig(id, {
      thinkingLevel: level,
    });
    setConfigState((current) =>
      current?.conversationId === id ? { conversationId: id, config } : current,
    );
  };

  const isEmpty = !conversationId || messageItems.length === 0;
  const isDetailOpen = detailOpen && Boolean(conversationId);

  const config =
    configState && configState.conversationId === conversationId ? configState.config : undefined;
  const model = config?.model ?? (!conversationId ? draftConfig.model : undefined);
  const models = config?.models ?? bootstrap.models;
  const thinkingLevel =
    config?.thinkingLevel ?? (!conversationId ? draftConfig.thinkingLevel : undefined);
  const thinkingLevels =
    config?.availableThinkingLevels ??
    models.find((item) => item.provider === model?.provider && item.id === model.id)
      ?.thinkingLevels ??
    [];
  return (
    <div className={"app-shell " + (isDetailOpen ? "detail-open" : "")}>
      <ConversationSidebar
        conversations={conversations}
        selectedId={conversationId}
        open={sidebarOpen}
        collapsed={sidebarCollapsed}
        onOpenChange={setSidebarOpen}
        onCollapse={() => setSidebarCollapsed(true)}
        onNew={startNew}
        onSelect={(id) => {
          navigate("/conversation/" + id);
          setSidebarOpen(false);
        }}
        onRename={async (id, title) => {
          const updated = await renameConversation(id, title);
          setConversations((items) => items.map((item) => (item.id === id ? updated : item)));
        }}
        onDelete={async (id) => {
          await deleteConversation(id);
          setConversations((items) => items.filter((item) => item.id !== id));
        }}
      />
      <section className="chat-shell">
        <header className="topbar">
          {sidebarCollapsed && (
            <Button
              className="sidebar-expand"
              variant="ghost"
              size="icon"
              onClick={() => setSidebarCollapsed(false)}
              aria-label="展开侧边栏"
            >
              <PanelLeftOpen size={18} />
            </Button>
          )}
          <Button
            className="sidebar-trigger"
            variant="ghost"
            size="icon"
            onClick={() => setSidebarOpen(true)}
            aria-label="打开会话列表"
          >
            <Menu size={18} />
          </Button>
          <span className="conversation-title">{"新会话"}</span>
          <div className="topbar-actions">
            {conversationId && (
              <Button
                className={"detail-toggle " + (detailOpen ? "detail-toggle-active" : "")}
                variant="ghost"
                type="button"
                onClick={() => setDetailOpen((open) => !open)}
                aria-label={detailOpen ? "关闭会话明细" : "打开会话明细"}
                title="会话明细"
              >
                <PanelRight size={18} />
                <span className="detail-toggle-label">会话明细</span>
              </Button>
            )}
          </div>
        </header>
        <main className={"chat-area " + (isEmpty ? "empty-chat-area" : "")}>
          {isEmpty ? (
            <EmptyConversation onPrompt={submit} />
          ) : (
            <div className="messages">
              {messageItems.map((item) => (
                <MessageItem key={item.id} item={item} showActions={item.kind === "message"} />
              ))}
              {(loading || busy) && <LoadingIndicator />}
              <div className="message-bottom-spacer" ref={messageBottomRef} aria-hidden />
            </div>
          )}
          {connectionError && <div className="connection-error">{connectionError}</div>}
        </main>
        <Composer
          busy={busy}
          loading={loading}
          model={model}
          models={models}
          thinkingLevel={thinkingLevel}
          thinkingLevels={thinkingLevels}
          skills={bootstrap.skills ?? []}
          selectedSkills={selectedSkills}
          onSelectedSkillsChange={setSelectedSkills}
          onSend={submit}
          onAbort={abort}
          onModelChange={changeModel}
          onThinkingChange={changeThinking}
          showScrollButton={showScrollButton}
          onScrollToBottom={() => {
            autoFollowRef.current = true;
            messageBottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
          }}
        />
      </section>
      <SessionDetailPanel
        key={conversationId}
        conversationId={conversationId}
        status={status}
        open={isDetailOpen}
        onClose={() => setDetailOpen(false)}
      />
    </div>
  );
}
