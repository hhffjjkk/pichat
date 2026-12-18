import { Button } from "@components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@components/ui/popover";
import { Slider } from "@components/ui/slider";
import { Textarea } from "@components/ui/textarea";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@components/ui/tooltip";
import type { MessageBehavior, ModelOption, SkillOption, ThinkingLevel } from "@shared/types";
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  FileText,
  ListFilter,
  Plus,
  Search,
  ShieldCheck,
  Square,
  X,
  Zap,
} from "lucide-react";
import { useEffect, useRef, useState, type ChangeEvent } from "react";

import type { SendMessageOptions } from "@/api";

const thinkingNames: Record<ThinkingLevel, string> = {
  off: "Off",
  minimal: "Minimal",
  low: "Low",
  medium: "Medium",
  high: "High",
  xhigh: "Extra high",
  max: "Max",
};

interface PendingAttachment {
  id: string;
  file: File;
  previewUrl?: string;
}

export function Composer({
  busy,
  loading,
  model,
  models,
  thinkingLevel,
  thinkingLevels,
  skills,
  selectedSkills,
  onSelectedSkillsChange,
  onSend,
  onAbort,
  onModelChange,
  onThinkingChange,
  showScrollButton,
  onScrollToBottom,
}: {
  busy: boolean;
  loading: boolean;
  model?: { provider: string; id: string };
  models: ModelOption[];
  thinkingLevel?: ThinkingLevel;
  thinkingLevels: ThinkingLevel[];
  skills: SkillOption[];
  selectedSkills: string[];
  onSelectedSkillsChange(skills: string[]): void;
  onSend(text: string, skills: string[], options: SendMessageOptions): void;
  onAbort(): Promise<void>;
  onModelChange(value: string): Promise<void>;
  onThinkingChange(value: ThinkingLevel): Promise<void>;
  showScrollButton: boolean;
  onScrollToBottom(): void;
}) {
  const [input, setInput] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsView, setSettingsView] = useState<"effort" | "models">("effort");
  const [skillOpen, setSkillOpen] = useState(false);
  const [skillSearch, setSkillSearch] = useState("");
  const [behaviorOpen, setBehaviorOpen] = useState(false);
  const [behavior, setBehavior] = useState<MessageBehavior>("steer");
  const [attachments, setAttachments] = useState<PendingAttachment[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewUrlsRef = useRef<Set<string>>(new Set());
  const hasSkills = skills.length > 0;
  const modelValue = model ? `${model.provider}/${model.id}` : "";
  const thinkingIndex = Math.max(0, thinkingLevels.indexOf(thinkingLevel ?? thinkingLevels[0]));
  const hasContent = input.trim().length > 0 || attachments.length > 0;
  const sendDisabled = loading || !hasContent;

  useEffect(() => {
    const urls = previewUrlsRef.current;
    return () => {
      for (const url of urls) URL.revokeObjectURL(url);
      urls.clear();
    };
  }, []);

  const filteredSkills = skills.filter(
    (s) =>
      s.name.toLowerCase().includes(skillSearch.toLowerCase()) ||
      s.description.toLowerCase().includes(skillSearch.toLowerCase()),
  );

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    if (files.length === 0) return;
    setAttachments((current) => [
      ...current,
      ...files.map((file) => {
        const previewUrl = file.type.startsWith("image/") ? URL.createObjectURL(file) : undefined;
        if (previewUrl) previewUrlsRef.current.add(previewUrl);
        return {
          id: crypto.randomUUID(),
          file,
          previewUrl,
        };
      }),
    ]);
    event.target.value = "";
  };

  const removeAttachment = (id: string) => {
    setAttachments((current) => {
      const removed = current.find((attachment) => attachment.id === id);
      if (removed?.previewUrl) {
        URL.revokeObjectURL(removed.previewUrl);
        previewUrlsRef.current.delete(removed.previewUrl);
      }
      return current.filter((attachment) => attachment.id !== id);
    });
  };

  const submit = () => {
    const text = input.trim();
    const files = attachments.map((attachment) => attachment.file);
    if ((!text && files.length === 0) || loading) return;
    setInput("");
    setAttachments([]);
    for (const attachment of attachments) {
      if (attachment.previewUrl) {
        URL.revokeObjectURL(attachment.previewUrl);
        previewUrlsRef.current.delete(attachment.previewUrl);
      }
    }
    onSend(text, selectedSkills, { attachments: files, behavior });
  };

  return (
    <footer className="composer-wrap">
      {showScrollButton && (
        <Button
          className="scroll-bottom-button"
          variant="ghost"
          size="icon"
          aria-label="滚动到底部"
          onClick={onScrollToBottom}
        >
          <ArrowDown size={18} />
        </Button>
      )}
      <div className="composer">
        {attachments.length > 0 && (
          <div className="composer-attachments">
            {attachments.map((attachment) => (
              <div className="composer-attachment" key={attachment.id}>
                {attachment.previewUrl ? (
                  <img src={attachment.previewUrl} alt={attachment.file.name} />
                ) : (
                  <FileText size={14} />
                )}
                <span className="composer-attachment-name">{attachment.file.name}</span>
                <button
                  type="button"
                  className="composer-attachment-remove"
                  onClick={() => removeAttachment(attachment.id)}
                  aria-label={`移除 ${attachment.file.name}`}
                >
                  <X size={12} />
                </button>
              </div>
            ))}
          </div>
        )}
        <Textarea
          value={input}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && event.altKey) {
              event.preventDefault();
              submit();
            }
          }}
          placeholder={
            busy
              ? `正在生成回复，按 ${behavior === "steer" ? "Steer" : "Follow-up"} 加入队列…`
              : "输入消息，按 Alt + Enter 发送…"
          }
          rows={1}
        />
        <div className="composer-toolbar">
          <div className="composer-actions">
            <input
              ref={fileInputRef}
              className="composer-file-input"
              type="file"
              multiple
              onChange={handleFileChange}
            />
            <Button
              className="composer-option-button"
              variant="ghost"
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="添加图片或文件"
              title="添加图片或文件"
            >
              <Plus size={16} />
            </Button>
            <Button
              className="composer-option-button permission-button"
              variant="ghost"
              type="button"
              aria-disabled="true"
              title="完整权限设置暂未实现"
            >
              <ShieldCheck size={15} />
              <span>完整权限</span>
              <ChevronDown size={14} />
            </Button>
            <Popover open={behaviorOpen} onOpenChange={setBehaviorOpen}>
              <PopoverTrigger asChild>
                <Button
                  className="composer-option-button behavior-trigger"
                  variant="ghost"
                  type="button"
                  aria-label="选择队列消息投递方式"
                >
                  <ListFilter size={15} />
                  <span>{behavior === "steer" ? "Steer" : "Follow-up"}</span>
                  <ChevronDown size={14} />
                </Button>
              </PopoverTrigger>
              <PopoverContent
                className="behavior-selector-popover"
                side="top"
                align="start"
                sideOffset={12}
              >
                <button
                  type="button"
                  className={
                    "behavior-option " + (behavior === "steer" ? "behavior-option-active" : "")
                  }
                  onClick={() => {
                    setBehavior("steer");
                    setBehaviorOpen(false);
                  }}
                >
                  <span className="behavior-option-title">Steer</span>
                  <span className="behavior-option-desc">打断当前运行并立即插入消息</span>
                </button>
                <button
                  type="button"
                  className={
                    "behavior-option " + (behavior === "followUp" ? "behavior-option-active" : "")
                  }
                  onClick={() => {
                    setBehavior("followUp");
                    setBehaviorOpen(false);
                  }}
                >
                  <span className="behavior-option-title">Follow-up</span>
                  <span className="behavior-option-desc">等待当前回复结束后再处理</span>
                </button>
              </PopoverContent>
            </Popover>
          </div>
          <div className="composer-right">
            <div className="composer-settings">
              <Popover open={hasSkills ? skillOpen : false} onOpenChange={setSkillOpen}>
                <PopoverTrigger asChild>
                  <Button
                    className="skill-selector-trigger"
                    variant="ghost"
                    type="button"
                    disabled={busy || !hasSkills}
                    aria-label={hasSkills ? "选择技能" : "当前没有可用技能"}
                    title={
                      hasSkills
                        ? "选择技能"
                        : "当前没有可用技能，请先在项目根目录的 skills/ 下安装 SKILL.md"
                    }
                  >
                    <Zap size={15} />
                    <span className="skill-selector-label">
                      {hasSkills
                        ? selectedSkills.length > 0
                          ? `技能 (${selectedSkills.length})`
                          : "技能"
                        : "无技能"}
                    </span>
                    <ChevronDown size={15} />
                  </Button>
                </PopoverTrigger>
                {hasSkills && (
                  <PopoverContent
                    className="skill-selector-popover"
                    side="top"
                    align="start"
                    sideOffset={12}
                  >
                    <div className="skill-search-wrap">
                      <Search size={14} className="skill-search-icon" />
                      <input
                        className="skill-search-input"
                        placeholder="搜索技能…"
                        value={skillSearch}
                        onChange={(e) => setSkillSearch(e.target.value)}
                      />
                    </div>
                    <div className="skill-list">
                      {filteredSkills.map((skill) => {
                        const checked = selectedSkills.includes(skill.name);
                        return (
                          <button
                            key={skill.name}
                            type="button"
                            className={"skill-option " + (checked ? "skill-option-active" : "")}
                            onClick={() => {
                              onSelectedSkillsChange(
                                checked
                                  ? selectedSkills.filter((s) => s !== skill.name)
                                  : [...selectedSkills, skill.name],
                              );
                            }}
                          >
                            <span className="skill-option-check" aria-hidden>
                              {checked ? "✓" : ""}
                            </span>
                            <span className="skill-option-text">
                              <span className="skill-option-name">{skill.name}</span>
                              <span className="skill-option-desc">{skill.description}</span>
                            </span>
                          </button>
                        );
                      })}
                      {filteredSkills.length === 0 && (
                        <span className="skill-empty">未找到匹配的技能</span>
                      )}
                    </div>
                  </PopoverContent>
                )}
              </Popover>
              <Popover
                open={settingsOpen}
                onOpenChange={(open) => {
                  setSettingsOpen(open);
                  if (!open) setSettingsView("effort");
                }}
              >
                <PopoverTrigger asChild>
                  <Button
                    className="model-selector-trigger"
                    variant="ghost"
                    type="button"
                    disabled={busy}
                    aria-label="选择模型和思考强度"
                  >
                    <span className="model-selector-name">{modelValue || "Select model"}</span>
                    <span className="model-selector-effort">
                      {thinkingLevel ? thinkingNames[thinkingLevel] : "Select effort"}
                    </span>
                    <ChevronDown size={15} />
                  </Button>
                </PopoverTrigger>
                <PopoverContent
                  className="model-selector-popover"
                  side="top"
                  align="end"
                  sideOffset={12}
                >
                  {settingsView === "effort" ? (
                    <div className="effort-selector">
                      <Button
                        className="effort-selector-heading"
                        variant="ghost"
                        type="button"
                        onClick={() => setSettingsView("models")}
                      >
                        <strong>
                          {thinkingLevel ? thinkingNames[thinkingLevel] : "Select effort"}
                        </strong>
                        <ChevronRight size={18} />
                        <span>{modelValue || "Select model"}</span>
                      </Button>
                      <div className="effort-slider-wrap">
                        <div className="effort-marks" aria-hidden="true">
                          {thinkingLevels.map((level, index) => (
                            <span
                              className={
                                index <= thinkingIndex
                                  ? "effort-mark effort-mark-active"
                                  : "effort-mark"
                              }
                              key={level}
                              title={thinkingNames[level]}
                            />
                          ))}
                        </div>
                        <Slider
                          className="effort-slider"
                          min={0}
                          max={Math.max(0, thinkingLevels.length - 1)}
                          step={1}
                          value={[thinkingIndex]}
                          disabled={thinkingLevels.length < 2}
                          aria-label="思考强度"
                          onValueChange={([index]) => {
                            const level = thinkingLevels[index];
                            if (!level) return;
                            onThinkingChange(level).catch(console.error);
                          }}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="model-selector-list">
                      <span className="model-selector-title">Select model</span>
                      {models.map((item) => {
                        const value = `${item.provider}/${item.id}`;
                        return (
                          <Button
                            className={
                              "model-selector-option " +
                              (value === modelValue ? "model-selector-option-active" : "")
                            }
                            variant="ghost"
                            type="button"
                            key={value}
                            onClick={() => {
                              setSettingsOpen(false);
                              onModelChange(value).catch(console.error);
                            }}
                          >
                            {value}
                          </Button>
                        );
                      })}
                    </div>
                  )}
                </PopoverContent>
              </Popover>
            </div>
            <div className="composer-send-actions">
              <TooltipProvider delayDuration={300}>
                {busy && hasContent && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span>
                        <Button
                          className="send-button"
                          size="icon"
                          type="button"
                          onClick={submit}
                          disabled={loading}
                          aria-label="发送到队列"
                        >
                          <ArrowUp size={18} />
                        </Button>
                      </span>
                    </TooltipTrigger>
                    <TooltipContent>
                      {behavior === "steer" ? "以 Steer 方式加入队列" : "以 Follow-up 方式加入队列"}
                    </TooltipContent>
                  </Tooltip>
                )}
                <Tooltip>
                  <TooltipTrigger asChild>
                    {busy ? (
                      <Button
                        className="send-button stop-button"
                        size="icon"
                        type="button"
                        onClick={() => void onAbort()}
                        aria-label="停止生成"
                      >
                        <Square size={14} fill="currentColor" />
                      </Button>
                    ) : (
                      <span>
                        <Button
                          className="send-button"
                          size="icon"
                          type="button"
                          onClick={submit}
                          disabled={sendDisabled}
                          aria-label="发送消息"
                        >
                          <ArrowUp size={18} />
                        </Button>
                      </span>
                    )}
                  </TooltipTrigger>
                  <TooltipContent>
                    {busy ? "停止生成" : sendDisabled ? "请输入内容后发送" : "发送消息"}
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </div>
          </div>
        </div>
      </div>
      <div className="composer-hint">
        <span>Alt + Enter 发送 · Enter 换行</span>
      </div>
    </footer>
  );
}
