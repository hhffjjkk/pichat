import { Button } from "@components/ui/button";
import type {
  ConversationConfig,
  ConversationConfigUpdate,
  ConversationDetail,
  QueueMode,
  RuntimeStatus,
  StreamEvent,
  ToolOption,
} from "@shared/types";
import {
  Activity,
  ArrowUp,
  Check,
  Copy,
  Download,
  Gauge,
  ListFilter,
  Loader2,
  Minimize2,
  Wrench,
  X,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

import {
  compactConversation,
  getConversationConfig,
  getConversationDetail,
  getConversationEvents,
  getConversationExportUrl,
  updateConversationConfig,
} from "@/api";

type DetailTab = "activity" | "context" | "config";

const statusLabels: Record<RuntimeStatus, string> = {
  ready: "就绪",
  running: "运行中",
  stopping: "停止中",
  compacting: "压缩中",
  error: "错误",
  cold: "未加载",
};

const tabs: { id: DetailTab; label: string; icon: ReactNode }[] = [
  { id: "activity", label: "活动", icon: <Activity size={14} /> },
  { id: "context", label: "上下文", icon: <Gauge size={14} /> },
  { id: "config", label: "本会话配置", icon: <Wrench size={14} /> },
];

function formatNumber(value: number) {
  return value.toLocaleString("en-US");
}

function formatTime(timestamp: number) {
  return new Date(timestamp).toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });
}

function eventTitle(event: StreamEvent) {
  return event.type === "runtime.status" ? "运行状态已变化" : event.type;
}

function eventSubtitle(event: StreamEvent) {
  if (event.type === "runtime.status") {
    const status = (event.payload as { status?: unknown } | null)?.status;
    return `运行状态：${typeof status === "string" ? status : "-"}`;
  }
  return event.type;
}

export function SessionDetailPanel({
  conversationId,
  status,
  open,
  onClose,
}: {
  conversationId?: string;
  status: RuntimeStatus;
  open: boolean;
  onClose(): void;
}) {
  const [tab, setTab] = useState<DetailTab>("context");
  const [detail, setDetail] = useState<ConversationDetail>();
  const [detailError, setDetailError] = useState("");
  const [events, setEvents] = useState<StreamEvent[]>([]);
  const [config, setConfig] = useState<ConversationConfig>();
  const [configError, setConfigError] = useState("");
  const [configSaving, setConfigSaving] = useState(false);
  const [compacting, setCompacting] = useState(false);
  const [actionError, setActionError] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open || !conversationId) return;
    let disposed = false;
    getConversationDetail(conversationId)
      .then((next) => {
        if (disposed) return;
        setDetail(next);
        setDetailError("");
      })
      .catch((error) => {
        if (!disposed) setDetailError((error as Error)?.message || "加载会话明细失败");
      });
    return () => {
      disposed = true;
    };
  }, [open, conversationId, status]);

  useEffect(() => {
    if (!open || !conversationId || tab !== "config") return;
    let disposed = false;
    getConversationConfig(conversationId)
      .then((next) => {
        if (disposed) return;
        setConfig(next);
        setConfigError("");
      })
      .catch((error) => {
        if (!disposed) setConfigError((error as Error)?.message || "加载会话配置失败");
      });
    return () => {
      disposed = true;
    };
  }, [open, conversationId, tab]);

  useEffect(() => {
    if (!open || !conversationId || tab !== "activity") return;
    let disposed = false;
    const load = () => {
      getConversationEvents(conversationId, 100)
        .then((next) => {
          if (!disposed) setEvents(next);
        })
        .catch(() => {
          // Keep the last successful timeline on transient errors.
        });
    };
    load();
    const timer = window.setInterval(load, 1500);
    return () => {
      disposed = true;
      window.clearInterval(timer);
    };
  }, [open, conversationId, tab, status]);

  if (!open || !conversationId) return null;

  const displayStatus = status === "cold" && detail ? detail.status : status;
  const modelText = detail ? `${detail.model.provider}/${detail.model.id}` : "—";
  const thinkingText = detail?.thinkingLevel ?? "—";
  const contextUsage = detail?.contextUsage;
  const contextPercent =
    contextUsage?.percent === null || contextUsage?.percent === undefined
      ? null
      : contextUsage.percent;
  const percentText = contextPercent === null ? "--" : `${contextPercent.toFixed(1)}%`;
  const progressWidth = contextPercent === null ? 0 : Math.min(100, Math.max(0, contextPercent));

  const patchConfig = async (update: ConversationConfigUpdate) => {
    if (!conversationId) return;
    setConfigSaving(true);
    setConfigError("");
    try {
      const next = await updateConversationConfig(conversationId, update);
      setConfig(next);
    } catch (error) {
      setConfigError((error as Error)?.message || "保存会话配置失败");
    } finally {
      setConfigSaving(false);
    }
  };

  const handleCompact = async () => {
    if (!conversationId) return;
    setCompacting(true);
    setActionError("");
    try {
      const next = await compactConversation(conversationId);
      setDetail(next);
    } catch (error) {
      setActionError((error as Error)?.message || "压缩上下文失败");
    } finally {
      setCompacting(false);
    }
  };

  const handleCopyWorkspace = async () => {
    const workspaceDir = detail?.conversation.workspaceDir;
    if (!workspaceDir) return;
    try {
      await navigator.clipboard.writeText(workspaceDir);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setActionError("复制工作区路径失败");
    }
  };

  const compactDisabled =
    compacting ||
    !detail ||
    displayStatus === "running" ||
    displayStatus === "stopping" ||
    displayStatus === "compacting";

  return (
    <aside className="detail-panel" aria-label="会话明细">
      <header className="detail-header">
        <div className="detail-title-row">
          <Activity size={16} />
          <h2>会话明细</h2>
          <span className={"detail-status detail-status-" + displayStatus}>
            <span className="detail-status-dot" aria-hidden />
            {statusLabels[displayStatus]}
          </span>
          <Button
            className="detail-close"
            variant="ghost"
            size="icon"
            type="button"
            onClick={onClose}
            aria-label="关闭会话明细"
          >
            <X size={16} />
          </Button>
        </div>
        <p className="detail-subtitle">查看 Pi session 的运行记录和上下文状态。</p>
        <dl className="detail-meta">
          <div>
            <dt>模型名</dt>
            <dd>{modelText}</dd>
          </div>
          <div>
            <dt>思考强度</dt>
            <dd>{thinkingText}</dd>
          </div>
        </dl>
      </header>

      <div className="detail-tabs" role="tablist">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            className={"detail-tab " + (tab === item.id ? "detail-tab-active" : "")}
            onClick={() => setTab(item.id)}
          >
            {item.icon}
            {item.label}
          </button>
        ))}
      </div>

      <div className="detail-body">
        {tab === "activity" && (
          <section className="detail-card">
            <div className="detail-timeline-header">
              <span>运行时时间线</span>
              <span>{events.length} 条</span>
            </div>
            {events.length === 0 ? (
              <div className="detail-empty">暂无运行事件</div>
            ) : (
              <div className="timeline-list">
                {events.map((event) => (
                  <div className="timeline-item" key={`${event.streamId}-${event.id}`}>
                    <span className="timeline-dot" aria-hidden />
                    <div className="timeline-main">
                      <strong>{eventTitle(event)}</strong>
                      <span>{eventSubtitle(event)}</span>
                    </div>
                    <time className="timeline-time">{formatTime(event.timestamp)}</time>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {tab === "context" && (
          <>
            {detailError && <div className="detail-error">{detailError}</div>}
            {!detail && !detailError && <div className="detail-empty">加载中…</div>}
            {detail && (
              <>
                <section className="detail-card">
                  <div className="detail-context-top">
                    <div>
                      <h3>上下文用量</h3>
                      <p className="detail-context-desc">当前会话占模型窗口的比例</p>
                    </div>
                    <strong className="detail-context-percent">{percentText}</strong>
                  </div>
                  <div className="detail-progress" aria-hidden>
                    <div className="detail-progress-fill" style={{ width: `${progressWidth}%` }} />
                  </div>
                  <div className="detail-context-tokens">
                    {contextUsage?.tokens === null || contextUsage?.tokens === undefined
                      ? "--"
                      : formatNumber(contextUsage.tokens)}{" "}
                    / {formatNumber(contextUsage?.contextWindow ?? 0)} tokens
                  </div>
                </section>

                <section className="detail-card">
                  <h3>会话统计</h3>
                  <div className="detail-stats">
                    <div className="detail-stat">
                      <span>输入 tokens</span>
                      <strong>{formatNumber(detail.stats.inputTokens)}</strong>
                    </div>
                    <div className="detail-stat">
                      <span>输出 tokens</span>
                      <strong>{formatNumber(detail.stats.outputTokens)}</strong>
                    </div>
                    <div className="detail-stat">
                      <span>缓存读取</span>
                      <strong>{formatNumber(detail.stats.cacheReadTokens)}</strong>
                    </div>
                    <div className="detail-stat">
                      <span>工具调用</span>
                      <strong>{formatNumber(detail.stats.toolCalls)}</strong>
                    </div>
                    <div className="detail-stat">
                      <span>估算费用</span>
                      <strong>${detail.stats.cost.toFixed(4)}</strong>
                    </div>
                  </div>
                </section>

                <section className="detail-card">
                  <h3>上下文操作</h3>
                  {actionError && <p className="detail-action-note">{actionError}</p>}
                  <Button
                    className="detail-primary-button"
                    type="button"
                    onClick={() => void handleCompact()}
                    disabled={compactDisabled}
                  >
                    {compacting ? (
                      <Loader2 className="running" size={14} />
                    ) : (
                      <Minimize2 size={14} />
                    )}
                    {compacting || displayStatus === "compacting" ? "压缩中…" : "压缩上下文"}
                  </Button>
                  <div className="detail-export-row">
                    <a
                      className="ui-button ui-button-outline ui-button-md detail-export-button"
                      href={getConversationExportUrl(conversationId, "jsonl")}
                    >
                      <Download size={14} />
                      导出 JSONL
                    </a>
                    <a
                      className="ui-button ui-button-outline ui-button-md detail-export-button"
                      href={getConversationExportUrl(conversationId, "html")}
                    >
                      <Download size={14} />
                      导出 HTML
                    </a>
                  </div>
                </section>

                <section className="detail-card">
                  <div className="detail-workspace-head">
                    <span className="detail-workspace-label">Workspace</span>
                    <Button
                      className="detail-copy-button"
                      variant="ghost"
                      size="icon"
                      type="button"
                      onClick={() => void handleCopyWorkspace()}
                      aria-label="复制工作区路径"
                      title="复制工作区路径"
                    >
                      {copied ? <Check size={14} /> : <Copy size={14} />}
                    </Button>
                  </div>
                  <div className="detail-workspace-path">{detail.conversation.workspaceDir}</div>
                </section>
              </>
            )}
          </>
        )}

        {tab === "config" && (
          <>
            {configError && <div className="detail-error">{configError}</div>}
            {!config && !configError && <div className="detail-empty">加载中…</div>}
            {config && (
              <>
                <section className="detail-card">
                  <h3>会话策略</h3>
                  <p className="detail-card-desc">只影响当前会话，不会修改全局设置。</p>
                  <div className="detail-row">
                    <span>自动压缩</span>
                    <Switch
                      checked={config.autoCompactionEnabled}
                      disabled={configSaving}
                      label="自动压缩"
                      onChange={(checked) => void patchConfig({ autoCompactionEnabled: checked })}
                    />
                  </div>
                  <div className="detail-row">
                    <span>自动重试</span>
                    <Switch
                      checked={config.autoRetryEnabled}
                      disabled={configSaving}
                      label="自动重试"
                      onChange={(checked) => void patchConfig({ autoRetryEnabled: checked })}
                    />
                  </div>
                </section>

                <section className="detail-card">
                  <h3>队列消费</h3>
                  <p className="detail-card-desc">
                    决定运行中收到的 Steer 和 Follow-up 消息按批还是逐条处理。
                  </p>
                  <div className="detail-queue-row">
                    <span className="detail-queue-label">
                      <ListFilter size={14} />
                      Steer 消费
                    </span>
                    <QueueChoice
                      value={config.steeringMode}
                      disabled={configSaving}
                      onChange={(mode) => void patchConfig({ steeringMode: mode })}
                    />
                  </div>
                  <div className="detail-queue-row">
                    <span className="detail-queue-label">
                      <ArrowUp size={14} />
                      Follow-up 消费
                    </span>
                    <QueueChoice
                      value={config.followUpMode}
                      disabled={configSaving}
                      onChange={(mode) => void patchConfig({ followUpMode: mode })}
                    />
                  </div>
                </section>

                <section className="detail-card">
                  <h3>工具覆盖</h3>
                  <p className="detail-card-desc">
                    直接启用或禁用当前会话的工具，不会修改全局设置。
                  </p>
                  <div className="detail-tools">
                    {config.tools.map((tool) => (
                      <ToolRow
                        key={tool.name}
                        tool={tool}
                        disabled={configSaving}
                        onToggle={(enabled) =>
                          void patchConfig({ tools: { [tool.name]: enabled } })
                        }
                      />
                    ))}
                  </div>
                </section>
              </>
            )}
          </>
        )}
      </div>
    </aside>
  );
}

function Switch({
  checked,
  disabled,
  label,
  onChange,
}: {
  checked: boolean;
  disabled?: boolean;
  label: string;
  onChange(checked: boolean): void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      className={"detail-switch " + (checked ? "detail-switch-on" : "")}
      onClick={() => onChange(!checked)}
    >
      <span className="detail-switch-thumb" />
    </button>
  );
}

function QueueChoice({
  value,
  disabled,
  onChange,
}: {
  value: QueueMode;
  disabled?: boolean;
  onChange(value: QueueMode): void;
}) {
  const options: { value: QueueMode; label: string }[] = [
    { value: "all", label: "全部" },
    { value: "one-at-a-time", label: "逐条" },
  ];
  return (
    <div className="detail-queue-choices" role="radiogroup">
      {options.map((option) => {
        const active = value === option.value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={disabled}
            className={"detail-queue-choice " + (active ? "detail-queue-choice-active" : "")}
            onClick={() => onChange(option.value)}
          >
            <span className="detail-queue-check" aria-hidden>
              {active ? <Check size={11} /> : null}
            </span>
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

function ToolRow({
  tool,
  disabled,
  onToggle,
}: {
  tool: ToolOption;
  disabled?: boolean;
  onToggle(enabled: boolean): void;
}) {
  return (
    <div className="detail-tool">
      <div className="detail-tool-head">
        <div className="detail-tool-title">
          <strong>{tool.name}</strong>
          <span>{tool.enabled ? "已启用" : "已禁用"}</span>
        </div>
        <Switch
          checked={tool.enabled}
          disabled={disabled}
          label={`${tool.name} 工具`}
          onChange={onToggle}
        />
      </div>
      <p className="detail-tool-desc">{tool.description}</p>
      <span className="detail-tool-meta">
        全局: {tool.globalEnabled ? "已启用" : "已禁用"} · 当前生效:{" "}
        {tool.enabled ? "已启用" : "已禁用"}
      </span>
    </div>
  );
}
