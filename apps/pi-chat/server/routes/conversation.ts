import { readFile } from "node:fs/promises";
import { basename } from "node:path";

import type { ConversationService } from "@server/conversation/service";
import { jsonBody } from "@server/utils";
import type {
  ChatImage,
  ConversationConfigUpdate,
  ConversationExportFormat,
  StreamEvent,
} from "@shared/types";
import { Hono } from "hono";
export function createConversationRoutes(conversationService: ConversationService) {
  const conversationApp = new Hono();

  conversationApp.post("/", async (ctx) => {
    const managedSession = await conversationService.createConversation();
    const snapshot = await conversationService.snapshot(managedSession.id);
    return ctx.json(snapshot);
  });

  conversationApp.get("/", async (ctx) => {
    const conversationList = await conversationService.list();
    return ctx.json(conversationList);
  });

  conversationApp.get("/:conversationId", async (ctx) => {
    const { conversationId } = ctx.req.param();
    const conversationSnapshot = await conversationService.snapshot(conversationId);
    return ctx.json(conversationSnapshot);
  });

  conversationApp.get("/:conversationId/config", async (ctx) => {
    const { conversationId } = ctx.req.param();
    const conversationConfig = await conversationService.getConfig(conversationId);
    return ctx.json(conversationConfig);
  });

  conversationApp.get("/:conversationId/detail", async (ctx) => {
    const { conversationId } = ctx.req.param();
    const conversationDetail = await conversationService.detail(conversationId);
    return ctx.json(conversationDetail);
  });

  conversationApp.post("/:conversationId/compact", async (ctx) => {
    const { conversationId } = ctx.req.param();
    const conversationDetail = await conversationService.compact(conversationId);
    return ctx.json(conversationDetail);
  });

  conversationApp.get("/:conversationId/export", async (ctx) => {
    const { conversationId } = ctx.req.param();
    const format = ctx.req.query("format");
    if (format !== "jsonl" && format !== "html") {
      throw new Error('Export format should be "jsonl" or "html"');
    }
    const exportFormat: ConversationExportFormat = format;
    const exportPath = await conversationService.export(conversationId, exportFormat);
    const content = await readFile(exportPath);
    const contentType =
      exportFormat === "html" ? "text/html; charset=utf-8" : "application/x-ndjson; charset=utf-8";
    return new Response(content, {
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `attachment; filename="${basename(exportPath)}"`,
        "Cache-Control": "no-store",
      },
    });
  });

  conversationApp.get("/:conversationId/events", (ctx) => {
    const { conversationId } = ctx.req.param();
    const limitQuery = ctx.req.query("limit") ?? "100";
    const parsedLimit = Number(limitQuery);
    const limit =
      Number.isSafeInteger(parsedLimit) && parsedLimit > 0 ? Math.min(parsedLimit, 500) : 100;
    const events = conversationService.getEventChannel(conversationId).recent(limit);
    return ctx.json(events);
  });

  conversationApp.patch("/:conversationId/config", async (ctx) => {
    const { conversationId } = ctx.req.param();
    const body = await jsonBody<ConversationConfigUpdate>(ctx.req.raw);
    // zod
    const patchedConversationConfig = await conversationService.updateConfig(conversationId, body);
    return ctx.json(patchedConversationConfig);
  });

  conversationApp.delete("/:conversationId", async (ctx) => {
    const { conversationId } = ctx.req.param();
    await conversationService.delete(conversationId);
    return ctx.json({
      deleted: true,
    });
  });

  conversationApp.patch("/:conversationId", async (ctx) => {
    const { conversationId } = ctx.req.param();
    const body = await jsonBody<{ title?: unknown }>(ctx.req.raw);
    if (typeof body.title !== "string") {
      throw new Error("Title should be a valid string");
    }
    const patchedConversation = await conversationService.rename(conversationId, body.title);
    return ctx.json(patchedConversation);
  });

  conversationApp.post("/:conversationId/abort", async (ctx) => {
    const { conversationId } = ctx.req.param();
    await conversationService.abort(conversationId);
    return ctx.json({
      aborted: true,
    });
  });

  conversationApp.post("/:conversationId/messages", async (ctx) => {
    const formData = await ctx.req.formData();
    const { conversationId } = ctx.req.param();
    const textEntry = formData.get("text");
    const userInput = typeof textEntry === "string" ? textEntry : "";
    const skillsRaw = formData.get("skills") as string | null;
    let skills: string[] = [];
    if (skillsRaw) {
      try {
        skills = JSON.parse(skillsRaw) as string[];
      } catch {
        // ignore malformed skills
      }
    }
    const behaviorEntry = formData.get("behavior");
    const behaviorValue = typeof behaviorEntry === "string" ? behaviorEntry : undefined;
    const streamingBehavior =
      behaviorValue === "steer" || behaviorValue === "followUp" ? behaviorValue : undefined;
    if (behaviorValue !== undefined && streamingBehavior === undefined) {
      throw new Error('Message behavior should be "steer" or "followUp"');
    }

    const images: ChatImage[] = [];
    const files: { name: string; data: Uint8Array }[] = [];
    for (const entry of formData.getAll("attachments")) {
      if (typeof entry === "string") continue;
      const buffer = Buffer.from(await entry.arrayBuffer());
      if (entry.type.startsWith("image/")) {
        images.push({
          type: "image",
          mimeType: entry.type,
          data: buffer.toString("base64"),
        });
      } else {
        files.push({
          name: entry.name,
          data: buffer,
        });
      }
    }

    await conversationService.send(
      conversationId,
      userInput,
      {
        images,
        files,
        streamingBehavior,
      },
      skills,
    );
    return ctx.json({ accepted: true }, 202);
  });

  conversationApp.get("/:conversationId/stream", (ctx) => {
    const { conversationId } = ctx.req.param();
    const afterQuery = ctx.req.query("after") ?? "0";
    const after =
      afterQuery === "latest"
        ? conversationService.getEventChannel(conversationId).lastId
        : Number(afterQuery);
    const safeAfter = Number.isSafeInteger(after) && after >= 0 ? after : 0;

    let unsubscribe: () => void;
    let heartbeat: ReturnType<typeof setInterval> | undefined;
    const channel = conversationService.getEventChannel(conversationId);
    const encoder = new TextEncoder();

    const body = new ReadableStream<Uint8Array>({
      start: (controller) => {
        const send = (event: StreamEvent) => {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
        };
        const { events } = channel.replay(safeAfter);
        for (const event of events) {
          send(event);
        }
        unsubscribe = channel.subscribe(send);
        heartbeat = setInterval(() => {
          controller.enqueue(encoder.encode(": keepalive\n\n"));
        }, 15_000);
      },
      cancel: () => {
        unsubscribe?.();
        if (heartbeat) {
          clearInterval(heartbeat);
        }
      },
    });
    return new Response(body, {
      headers: {
        "Cache-Control": "no-cache, no-transform",
        "Content-Type": "text/event-stream",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      },
    });
  });

  return conversationApp;
}
