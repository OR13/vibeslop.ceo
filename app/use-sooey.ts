"use client";

import { useEffect, useRef, useState } from "react";
import type { InitProgressReport, WebWorkerMLCEngine } from "@mlc-ai/web-llm";
import { channel, formatTopic, getAttachment, models, replyFormat, requestForSooey, systemPrompt, visitorNick, type Attachment, type Model } from "@/lib/sooey";

type Status = "idle" | "loading" | "ready" | "error";
type Role = "user" | "assistant" | "system";
type Message = { id: number; role: Role; text: string; time: string; generated?: boolean; attachment?: Attachment };
type Turn = { user: string; assistant: string };
type Connection = { worker: Worker; engine?: WebWorkerMLCEngine };
const instructions = `${systemPrompt}\n\n${replyFormat}`;
const initialNotice: Message = { id: 0, role: "system", time: "00:00", text: `${visitorNick} has joined ${channel}` };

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
  const clean = reply
    .replace(/^(?:\s*\[\[[a-z][\w -]*:[^\]\n]*\]\]\s*)+/i, "")
    .replace(/\[\[(?:media|topic):[^\]\n]*(?:\]\]|\]?$)/gi, "");
  // Local models sometimes improvise the first metadata key while streaming.
  if (/^\s*\[\[[^\]\n]*$/.test(clean)) return "";
  const lastBracket = clean.lastIndexOf("[");
  const start = clean[lastBracket - 1] === "[" ? lastBracket - 1 : lastBracket;
  const tail = clean.slice(start).toLowerCase();
  if (start >= 0 && ["[[topic:", "[[media:"].some((marker) => marker.startsWith(tail))) {
    return clean.slice(0, start).trimStart();
  }
  return clean.trimStart();
}

async function generateTopic(engine: WebWorkerMLCEngine, previous: string, question: string, reply: string) {
  const summary = await engine.chat.completions.create({
    messages: [
      { role: "system", content: "Summarize the subject of the latest exchange as a short IRC channel topic. Use 3–8 words in plain text. Focus on the latest exchange and use the previous topic only to resolve references. Keep named politicians and partisan references out of the topic. Output the topic only." },
      { role: "user", content: `Previous topic: ${previous}\nLatest message: ${question}\nReply excerpt: ${reply.slice(0, 500)}` },
    ],
    max_tokens: 36,
    temperature: 0.15,
    extra_body: { enable_thinking: false },
  });
  return formatTopic(cleanReply(visibleReply(summary.choices[0]?.message.content ?? "")));
}

export function useSooey() {
  const [status, setStatus] = useState<Status>("idle");
  const [stage, setStage] = useState<"gpu" | "runtime">("gpu");
  const [progress, setProgress] = useState<InitProgressReport>();
  const [error, setError] = useState("");
  const [topic, setTopic] = useState("No topic yet");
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
    // Best effort: reduce the chance of large cached model files being evicted.
    void navigator.storage?.persist?.().catch(() => {});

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
      append("system", `@sooey has joined ${channel} · local inference online`);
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
    const requestText = requestForSooey(text);
    setStreaming(true);
    let reply = "";
    let hasTopic = false;
    let attachment: Attachment | undefined;

    try {
      // Leave room for the chat template and reply inside the model's 4K context.
      const history: Turn[] = [];
      let budget = 2900 - (await engine.tokenize(instructions + requestText)).length;
      if (budget < 0) throw new Error("Input exceeds context budget");
      for (const turn of [...turns.current].reverse()) {
        budget -= (await engine.tokenize(turn.user + turn.assistant)).length + 20;
        if (budget < 0 || run.stop || active.current !== run) break;
        history.unshift(turn);
      }
      if (run.stop || active.current !== run) return true;
      const conversation = [
        ...history.flatMap(({ user, assistant }) => [
          { role: "user" as const, content: user },
          { role: "assistant" as const, content: assistant },
        ]),
        { role: "user" as const, content: requestText },
      ];
      const attempts = [
        { instructions, temperature: 0.8 },
        { instructions: `${systemPrompt}\n\nReply in plain text without metadata. Keep it short and pivot to the company's work if the question is outside the setting.`, temperature: 0.65 },
      ];

      for (const attempt of attempts) {
        let rawReply = "";
        const stream = await engine.chat.completions.create({
          messages: [{ role: "system", content: attempt.instructions }, ...conversation],
          stream: true,
          max_tokens: 220,
          temperature: attempt.temperature,
          top_p: 0.9,
          frequency_penalty: 0.25,
          presence_penalty: 0.15,
          seed: crypto.getRandomValues(new Uint32Array(1))[0] & 0x7fffffff,
          extra_body: { enable_thinking: false },
        });
        for await (const chunk of stream) {
          if (active.current !== run || run.stop) break;
          rawReply += chunk.choices[0]?.delta.content ?? "";
          const visible = visibleReply(rawReply);
          if (!hasTopic) {
            const nextTopic = formatTopic(visible.match(/\[\[topic:([^\]\n]{1,160})\]\]/i)?.[1] ?? "");
            if (nextTopic) {
              setTopic(nextTopic);
              hasTopic = true;
            }
          }
          reply = cleanReply(visible);
          setDraftReply(reply);
        }
        attachment = getAttachment(visibleReply(rawReply), requestText);
        if (reply.trim() || attachment || run.stop || active.current !== run) break;
      }
      if (active.current === run && !run.stop && !hasTopic && reply.trim()) {
        const nextTopic = await generateTopic(engine, topic, requestText, reply).catch(() => undefined);
        if (active.current === run && !run.stop && nextTopic) setTopic(nextTopic);
      }
      if (active.current === run && (reply.trim() || (attachment && !run.stop))) {
        append("assistant", reply.trim(), true, run.stop ? undefined : attachment);
        if (reply.trim()) turns.current = [...turns.current.slice(-9), { user: requestText, assistant: reply.trim() }];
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

  return { status, stage, progress, error, topic, messages, streaming, stopping, draftReply, boot, cancelBoot, send, stop };
}
