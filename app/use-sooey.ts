"use client";

import { useEffect, useRef, useState } from "react";
import type { ChatCompletionRequestStreaming, InitProgressReport, WebWorkerMLCEngine } from "@mlc-ai/web-llm";
import { assistantNick, channel, formatTopic, models, prompts, replyFormat, requestForSooey, suggestedPrompts, systemPrompt, visitorNick, withReplyEmojis, type Model } from "@/lib/sooey";
import type { TranscriptTurn } from "@/lib/vcon";

type Status = "idle" | "loading" | "ready" | "error";
type Role = "user" | "assistant" | "system";
type Message = { id: number; text: string; time: string } & ({ role: "system" } | TranscriptTurn);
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
    .replace(/\[\[\s*["']?[a-z][\w -]*["']?\s*:[^\]\r\n]*(?:\]\]|\]?(?=\r?\n|$))/gi, "")
    .replace(/^\s*(?:\[\[[^\]\r\n]*\]\][ \t]*(?:\r?\n|$))+/, "");
  // Hide unfinished metadata while tokens are still arriving.
  const start = clean.lastIndexOf("[[");
  if (start >= 0 && /^\[\[[^\]\r\n]*\]?$/.test(clean.slice(start))) {
    return clean.slice(0, start).trimStart();
  }
  return clean.trimStart();
}

type StreamText = (request: Omit<ChatCompletionRequestStreaming, "stream" | "stream_options">) => AsyncIterable<string>;

function createTokenMeter() {
  let count = 0;
  const listeners = new Set<() => void>();
  return {
    getSnapshot: () => count,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    setCount(next: number) {
      if (next === count) return;
      count = next;
      listeners.forEach((listener) => listener());
    },
  };
}

export type TokenMeter = Pick<ReturnType<typeof createTokenMeter>, "getSnapshot" | "subscribe">;

async function generateFollowUps(
  streamText: StreamText,
  previous: string,
  question: string,
  reply: string,
  needTopic: boolean,
) {
  const format = needTopic
    ? "Start with Topic: followed by a neutral 3–8 word summary. Then write three questions, one per line."
    : "Write three questions, one per line.";
  let summary = "";
  for await (const delta of streamText({
    messages: [
      { role: "system", content: `Suggest three short, distinct questions the human could ask next about the latest exchange. Each must end with a question mark. ${format} Keep named politicians and partisan references out of this output. Do not answer the questions.` },
      { role: "user", content: `Previous topic: ${previous}\nLatest message: ${question}\nReply excerpt: ${reply.slice(0, 500)}` },
    ],
    max_tokens: 78,
    temperature: 0.35,
    extra_body: { enable_thinking: false },
  })) summary += delta;
  const lines = visibleReply(summary).split(/\r?\n/);
  const topic = lines.find((line) => /^\s*topic:/i.test(line)) ?? "";
  const questions = lines.filter((line) => /\?$/.test(line.trim()) && line !== topic).join("|");
  return { topic: formatTopic(topic), questions };
}

export function useSooey() {
  const [status, setStatus] = useState<Status>("idle");
  const [stage, setStage] = useState<"gpu" | "runtime">("gpu");
  const [progress, setProgress] = useState<InitProgressReport>();
  const [error, setError] = useState("");
  const [topic, setTopic] = useState("");
  const [messages, setMessages] = useState<Message[]>([initialNotice]);
  const [streaming, setStreaming] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [draftReply, setDraftReply] = useState("");
  const [tokenMeter] = useState(createTokenMeter);
  const [suggestions, setSuggestions] = useState(prompts);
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

  function append(role: Role, text: string) {
    const now = new Date();
    const time = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
    const fields = { id: nextId.current++, text, time };
    const message: Message = role === "system" ? { ...fields, role } : { ...fields, role, sentAt: now.toISOString() };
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
      append("system", `${assistantNick} has joined ${channel} · local inference online`);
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
    let replyTopic = "";
    let followUps = "";

    const streamText: StreamText = async function* (request) {
      const startingCount = tokenMeter.getSnapshot();
      let streamedTokens = 0;
      let completionTokens: number | undefined;
      try {
        const stream = await engine.chat.completions.create({
          ...request,
          stream: true,
          stream_options: { include_usage: true },
        });
        for await (const chunk of stream) {
          if (active.current !== run) break;
          completionTokens = chunk.usage?.completion_tokens ?? completionTokens;
          const choice = chunk.choices[0];
          // A WebLLM delta normally represents one sampled token. Final
          // usage corrects for tokens buffered together, such as emoji.
          if (choice?.finish_reason === null) {
            streamedTokens += 1;
            tokenMeter.setCount(startingCount + streamedTokens);
          }
          if (run.stop) {
            // Drain the stopped stream to collect its final usage.
            if (choice?.finish_reason === null) engine.interruptGenerate();
            continue;
          }
          if (choice?.delta.content) yield choice.delta.content;
        }
      } finally {
        if (active.current === run) {
          tokenMeter.setCount(startingCount + (completionTokens ?? streamedTokens));
        }
      }
    };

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
        for await (const delta of streamText({
          messages: [{ role: "system", content: attempt.instructions }, ...conversation],
          max_tokens: 245,
          temperature: attempt.temperature,
          top_p: 0.9,
          frequency_penalty: 0.25,
          presence_penalty: 0.15,
          seed: crypto.getRandomValues(new Uint32Array(1))[0] & 0x7fffffff,
          extra_body: { enable_thinking: false },
        })) {
          rawReply += delta;
          const visible = visibleReply(rawReply);
          if (!replyTopic) {
            const nextTopic = formatTopic(visible.match(/\[\[topic:([^\]\n]{1,160})\]\]/i)?.[1] ?? "");
            if (nextTopic) {
              setTopic(nextTopic);
              replyTopic = nextTopic;
            }
          }
          followUps = visible.match(/\[\[next:([^\]\r\n]{1,360})\]\]/i)?.[1] ?? "";
          reply = cleanReply(visible);
          setDraftReply(reply);
        }
        if (reply.trim() || run.stop || active.current !== run) break;
      }
      if (active.current === run && !run.stop && (!replyTopic || !followUps) && reply.trim()) {
        const metadata = await generateFollowUps(streamText, replyTopic || topic, requestText, reply, !replyTopic).catch(() => undefined);
        if (active.current === run && !run.stop && metadata) {
          if (!replyTopic && metadata.topic) {
            replyTopic = metadata.topic;
            setTopic(replyTopic);
          }
          if (!followUps) followUps = metadata.questions;
        }
      }
      if (active.current === run && reply.trim()) {
        const textReply = run.stop ? reply.trim() : withReplyEmojis(reply.trim(), text);
        append("assistant", textReply);
        setSuggestions(suggestedPrompts(followUps, replyTopic || topic, text));
        turns.current = [...turns.current.slice(-9), { user: requestText, assistant: textReply }];
      } else if (active.current === run && !run.stop) {
        append("system", "Sooey returned an empty reply. Try sending again.");
      }
    } catch (cause) {
      if (active.current === run && !run.stop) {
        console.error("Sooey generation failed", cause);
        append("system", reply.trim() ? "Reply interrupted. Try sending again." : "Could not generate a reply. Try a shorter message or reload the tab.");
        if (reply.trim()) append("assistant", reply.trim());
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

  return { status, stage, progress, error, topic, messages, streaming, stopping, draftReply, tokenMeter, suggestions, boot, cancelBoot, send, stop };
}
