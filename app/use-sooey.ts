"use client";

import { useEffect, useRef, useState } from "react";
import type { InitProgressReport, WebWorkerMLCEngine } from "@mlc-ai/web-llm";
import { getAttachment, greeting, models, systemPrompt, type Attachment, type Model } from "@/lib/sooey";

type Status = "idle" | "loading" | "ready" | "error";
type Role = "user" | "assistant" | "system";
type Message = { id: number; role: Role; text: string; time: string; generated?: boolean; attachment?: Attachment };
type Turn = { user: string; assistant: string };
type Connection = { worker: Worker; engine?: WebWorkerMLCEngine };
const initialNotice: Message = { id: 0, role: "system", time: "00:00", text: "guest_013 has joined #trough" };

function visibleReply(raw: string) {
  const text = raw.trimStart();
  const opening = "<think>";
  const closing = "</think>";
  if (opening.startsWith(text)) return "";
  if (!text.startsWith(opening)) return text;
  const end = text.indexOf(closing, opening.length);
  return end < 0 ? "" : text.slice(end + closing.length).trimStart();
}

function cleanReply(reply: string) {
  return reply.replace(/\[\[media:[^\]\n]*(?:\]\]|\]?$)/gi, "").replace(/\[\[?(?:m(?:e(?:d(?:i(?:a)?)?)?)?)?$/i, "").trimStart();
}

export function useSooey() {
  const [status, setStatus] = useState<Status>("idle");
  const [stage, setStage] = useState<"gpu" | "runtime">("gpu");
  const [progress, setProgress] = useState<InitProgressReport>();
  const [error, setError] = useState("");
  const [messages, setMessages] = useState<Message[]>([initialNotice]);
  const [streaming, setStreaming] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [draftReply, setDraftReply] = useState("");
  const connection = useRef<Connection | null>(null);
  const bootAttempt = useRef<symbol | null>(null);
  const active = useRef<{ stop: boolean } | null>(null);
  const nextId = useRef(1);
  const turns = useRef<Turn[]>([]);

  useEffect(() => () => {
    bootAttempt.current = null;
    connection.current?.worker.terminate();
    connection.current = null;
    active.current = null;
  }, []);

  function append(role: Role, text: string, generated = false, attachment?: Attachment) {
    const time = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
    const message = { id: nextId.current++, role, text, time, generated, attachment };
    setMessages((current) => [...current, message]);
  }

  function disconnect() {
    bootAttempt.current = null;
    connection.current?.worker.terminate();
    connection.current = null;
    active.current = null;
    setStreaming(false);
    setStopping(false);
    setDraftReply("");
  }

  async function boot(model: Model) {
    if (bootAttempt.current || connection.current) return;
    const attempt = Symbol();
    bootAttempt.current = attempt;
    setError("");
    setProgress(undefined);
    setStage("gpu");
    setStatus("loading");

    function fail(message: string) {
      disconnect();
      setError(message);
      setStatus("error");
    }

    try {
      const adapter = await navigator.gpu?.requestAdapter();
      if (bootAttempt.current !== attempt) return;
      if (!adapter) {
        fail("WebGPU is unavailable. Open this page in a WebGPU-enabled browser on a supported device.");
        return;
      }
      if (!adapter.features.has("shader-f16")) {
        fail("These models require WebGPU with 16-bit shader support. Try a different browser or device.");
        return;
      }

      setStage("runtime");
      const { CreateWebWorkerMLCEngine, prebuiltAppConfig } = await import("@mlc-ai/web-llm");
      if (bootAttempt.current !== attempt) return;
      const worker = new Worker(new URL("../lib/sooey.worker.ts", import.meta.url), { type: "module" });
      const current: Connection = { worker };
      connection.current = current;
      worker.addEventListener("error", () => {
        if (connection.current === current) fail("The model worker stopped. Retry or choose a smaller model.");
      });
      const engine = await CreateWebWorkerMLCEngine(worker, models[model].id, {
        appConfig: { ...prebuiltAppConfig, cacheBackend: "indexeddb" },
        initProgressCallback: (report) => {
          if (connection.current === current) setProgress(report);
        },
      });
      if (connection.current !== current) return;
      current.engine = engine;
      bootAttempt.current = null;
      setStatus("ready");
      append("system", "@sooey has joined #trough · local inference online");
      if (!turns.current.length) append("assistant", greeting);
      return true;
    } catch (cause) {
      if (bootAttempt.current !== attempt) return;
      console.error("Sooey boot failed", cause);
      fail("The model could not load. Check your connection and available storage, then retry or choose a smaller model.");
    }
  }

  function cancelBoot() {
    disconnect();
    setStatus("idle");
  }

  async function send(input: string) {
    const engine = connection.current?.engine;
    const text = input.trim();
    if (!engine || !text || active.current) return false;
    const run = { stop: false };
    active.current = run;
    append("user", text);
    setStreaming(true);
    let rawReply = "";
    let reply = "";

    try {
      // Leave room for the chat template and reply inside the model's 4K context.
      const history: Turn[] = [];
      let budget = 2900 - (await engine.tokenize(systemPrompt + text)).length;
      if (budget < 0) throw new Error("Input exceeds context budget");
      for (const turn of [...turns.current].reverse()) {
        budget -= (await engine.tokenize(turn.user + turn.assistant)).length + 20;
        if (budget < 0 || run.stop || active.current !== run) break;
        history.unshift(turn);
      }
      if (run.stop || active.current !== run) return true;
      const stream = await engine.chat.completions.create({
        messages: [
          { role: "system", content: systemPrompt },
          ...history.flatMap(({ user, assistant }) => [
            { role: "user" as const, content: user },
            { role: "assistant" as const, content: assistant },
          ]),
          { role: "user", content: text },
        ],
        stream: true,
        max_tokens: 520,
        temperature: 0.85,
        extra_body: { enable_thinking: false },
      });
      for await (const chunk of stream) {
        if (active.current !== run || run.stop) break;
        rawReply += chunk.choices[0]?.delta.content ?? "";
        reply = cleanReply(visibleReply(rawReply));
        setDraftReply(reply);
      }
      if (active.current === run && reply.trim()) {
        append("assistant", reply.trim(), true, run.stop ? undefined : getAttachment(visibleReply(rawReply), text));
        turns.current = [...turns.current.slice(-9), { user: text, assistant: reply.trim() }];
      } else if (active.current === run && !run.stop) {
        append("system", "Sooey returned an empty reply. Try sending again.");
      }
    } catch (cause) {
      if (active.current === run && !run.stop) {
        console.error("Sooey generation failed", cause);
        append("system", reply.trim() ? "Reply interrupted. Try sending again." : "Could not generate a reply. Try a shorter message or reload the tab.");
        if (reply.trim()) append("assistant", reply.trim(), true);
      }
    } finally {
      if (active.current === run) {
        if (run.stop) append("system", "Generation stopped.");
        active.current = null;
        setStreaming(false);
        setStopping(false);
        setDraftReply("");
      }
    }
    return true;
  }

  function stop() {
    if (!active.current) return;
    active.current.stop = true;
    setStopping(true);
    connection.current?.engine?.interruptGenerate();
  }

  return { status, stage, progress, error, messages, streaming, stopping, draftReply, boot, cancelBoot, send, stop };
}
