"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import Link from "next/link";
import { Activity, ArrowDown, ArrowRight, ChevronRight, Cpu, Download, Hash, Square, Terminal } from "lucide-react";
import { assistantNick, channel, models, slogans, visitorNick, type Model } from "@/lib/sooey";
import { sourceUrl } from "@/lib/site";
import { createTranscriptVCon } from "@/lib/vcon";
import { BootBackdrop } from "./boot-backdrop";
import { useSooey, type TokenMeter } from "./use-sooey";

const modelOptions = Object.keys(models) as Model[];

function TypedSlogan({ slogan }: { slogan: string }) {
  const [length, setLength] = useState(0);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let count = 0;
    const timer = window.setInterval(() => {
      count += 1;
      setLength(count);
      if (count === slogan.length) window.clearInterval(timer);
    }, 24);
    return () => window.clearInterval(timer);
  }, [slogan]);

  return (
    <span className="slogan-copy" aria-hidden="true">
      <span className="slogan-layout">{slogan}</span>
      <span className="slogan-typed">{slogan.slice(0, length)}{length < slogan.length && <span className="slogan-caret">▌</span>}</span>
    </span>
  );
}

type BootState = Pick<ReturnType<typeof useSooey>, "stage" | "progress">;

function BootProgress({ stage, progress, model, queued, onCancel }: BootState & {
  model: Model;
  queued: boolean;
  onCancel: () => void;
}) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const start = performance.now();
    const timer = window.setInterval(() => setSeconds(Math.floor((performance.now() - start) / 1000)), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const report = progress?.text ?? "";
  const downloading = /Fetching param cache/i.test(report);
  const cached = /Loading model from cache/i.test(report);
  const compiling = /shader modules/i.test(report);
  const percentage = progress && Math.round(Math.min(1, Math.max(0, progress.progress)) * 100);
  const label = downloading ? "Downloading model weights"
    : cached ? "Reading cached model weights"
    : compiling ? "Preparing GPU shaders"
    : stage === "gpu" ? "Checking WebGPU" : "Starting the local runtime";
  const detail = report.match(/[\d.]+\s*(?:MB|GB) fetched|\d+\/\d+/)?.[0];
  const clock = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

  return (
    <div className="boot-progress">
      <p className="boot-model">Qwen3.5 {model} <span>·</span> ~{models[model].download} first download</p>
      <div className="progress-box">
        <div className="progress-status">
          <label htmlFor="boot-progress" aria-live="polite">{label}</label>
          {percentage !== undefined && <span>{percentage}%</span>}
        </div>
        <progress id="boot-progress" max={100} value={percentage} />
        <div className="progress-detail"><span>{detail || "Keep this tab open"}</span><span>{clock} elapsed</span></div>
      </div>
      <p>{queued ? "Your message will send as soon as Sooey is ready." : "First boot can take a few minutes. This browser caches the model for later visits."}</p>
      <button type="button" className="quiet" onClick={onCancel}>Cancel boot</button>
    </div>
  );
}

function RedeemedTokens({ meter }: { meter: TokenMeter }) {
  const count = useSyncExternalStore(meter.subscribe, meter.getSnapshot, () => 0);
  return <span className="metric-value"><strong>{count.toLocaleString("en-US")}</strong> <span>tokens redeemed</span></span>;
}

export function Standup() {
  const { status, stage, progress, error, topic, messages, streaming, stopping, draftReply, tokenMeter, suggestions, boot, cancelBoot, send, stop } = useSooey();
  const [model, setModel] = useState<Model>("2B");
  const [input, setInput] = useState("");
  const [bulletin, setBulletin] = useState(0);
  const [queued, setQueued] = useState(false);
  const shell = useRef<HTMLElement>(null);
  const transcript = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);
  const ready = status === "ready";
  const loading = status === "loading";
  const transcriptTurns = messages.filter((message) => message.role !== "system");
  const [acronym, slogan] = slogans[bulletin];
  useEffect(() => {
    if (atBottom.current && transcript.current) {
      transcript.current.scrollTop = transcript.current.scrollHeight;
    }
  }, [messages, draftReply]);

  useEffect(() => {
    const element = shell.current;
    const viewport = window.visualViewport;
    if (!ready || !element || !viewport) return;

    function fitChat() {
      if (!element || !viewport) return;
      if (viewport.scale === 1) {
        element.style.setProperty("--chat-height", `${viewport.height}px`);
        element.style.setProperty("--chat-top", `${viewport.offsetTop}px`);
      } else {
        element.style.removeProperty("--chat-height");
        element.style.removeProperty("--chat-top");
      }
      if (atBottom.current && transcript.current) {
        transcript.current.scrollTop = transcript.current.scrollHeight;
      }
    }

    fitChat();
    viewport.addEventListener("resize", fitChat);
    viewport.addEventListener("scroll", fitChat);
    return () => {
      viewport.removeEventListener("resize", fitChat);
      viewport.removeEventListener("scroll", fitChat);
      element.style.removeProperty("--chat-height");
      element.style.removeProperty("--chat-top");
    };
  }, [ready]);

  async function startBoot(message?: string) {
    setQueued(Boolean(message));
    if (await boot(model) && message) {
      atBottom.current = true;
      void send(message);
      setInput("");
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = input.trim();
    if (loading || streaming || !message) return;
    if (!ready) {
      void startBoot(message);
      return;
    }
    sendMessage(message);
    setInput("");
  }

  function sendMessage(message: string) {
    atBottom.current = true;
    void send(message);
  }

  function downloadTranscript() {
    const vcon = createTranscriptVCon(transcriptTurns, topic);
    if (!vcon) return;

    const file = new Blob([JSON.stringify(vcon, null, 2)], { type: "application/vcon" });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${channel.slice(1)}-${vcon.created_at.replace(/[:.]/g, "-")}.vcon`;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <main ref={shell} className={ready ? "shell session" : "shell"}>
      {!ready && (
        <>
          <header className="mast">
            <div className="wordmark"><span className="brand-mark"><Terminal size={19} aria-hidden="true" /></span> vibeslop<span className="domain">.ceo</span></div>
            <a className="source-link" href={sourceUrl}>view source</a>
          </header>

          <section className="intro" aria-labelledby="tagline">
            <h1 id="tagline">Few understand<br />Sooey Super Intelligence <span>(SSI).</span></h1>
          </section>
        </>
      )}

      <section className="panel terminal" aria-label="IRC chat">
        <header className="panel-heading channel">
          <div className="channel-name"><Hash size={16} aria-hidden="true" /><h2 aria-label={channel}>{channel.slice(1)}</h2></div>
          <span className="topic" aria-live="polite" title={topic || undefined}>{topic || "No topic yet"}</span>
          {ready ? (
            <div className="channel-actions">
              <div className="channel-metric">
                <span className="metric-label"><Activity size={13} aria-hidden="true" /> Gross Domestic Prose</span>
                <RedeemedTokens meter={tokenMeter} />
              </div>
              <button className="quiet download-transcript" type="button" aria-label="Download transcript"
                title="Download transcript (.vcon)" disabled={!transcriptTurns.length} onClick={downloadTranscript}>
                <Download size={15} aria-hidden="true" />
                <span>Download transcript</span>
              </button>
            </div>
          ) : <span className="link-state"><span className="led" /> {loading ? "BOOTING" : "STANDBY"}</span>}
        </header>
        {ready ? (
          <div className="transcript" ref={transcript} tabIndex={0} aria-label="Chat history"
            onScroll={(event) => {
              const el = event.currentTarget;
              atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
            }}>
            <div role="log" aria-live="polite" aria-relevant="additions">
              {messages.map(({ id, role, text, time }) => (
                <div className={`line ${role}`} key={id}>
                  <time>{time}</time>
                  <span className="nick">{role === "assistant" ? `<${assistantNick}>` : role === "user" ? `<${visitorNick}>` : "***"}</span>
                  <p>{text}</p>
                </div>
              ))}
            </div>
            {streaming && <div className="line assistant">
              <time>{messages.at(-1)?.time}</time><span className="nick">{`<${assistantNick}>`}</span>
              <p aria-live="off">{draftReply || "Typing…"} <span className="caret" aria-hidden="true">▌</span></p>
            </div>}
          </div>
        ) : (
          <div className="boot-stage">
            <div className="boot-lines" aria-hidden="true"><span>00:00</span> <b>***</b> {visitorNick} has joined {channel}</div>
            <div className={loading ? "boot-card booting" : "boot-card"}>
              <BootBackdrop />
              <div className="boot-content">
                <div className="boot-label"><Cpu size={15} aria-hidden="true" /> LOCAL INFERENCE</div>
                <h3>{loading ? "Sooey is booting." : "Call Sooey."}</h3>
                {loading ? (
                  <BootProgress stage={stage} progress={progress} model={model} queued={queued} onCancel={cancelBoot} />
                ) : (
                  <>
                    <p>A free IRC-style chat with a fictional AI security CEO. First boot downloads a model that runs on this device.</p>
                    <div className="boot-ticker" aria-label="Company ticker">
                      <Activity className="ticker-icon" size={15} aria-hidden="true" />
                      <strong>{acronym}</strong>
                      <span className="sr-only" aria-live="polite">{slogan}</span>
                      <TypedSlogan key={acronym} slogan={slogan} />
                      <button className="quiet" type="button" aria-label="Next ticker headline"
                        onClick={() => setBulletin((current) => (current + 1) % slogans.length)}>
                        <ChevronRight size={16} aria-hidden="true" />
                      </button>
                    </div>
                    <div className="boot-actions">
                      <label className="model-select">
                        <span className="sr-only">Model size</span>
                        <select value={model} onChange={(event) => setModel(event.target.value as Model)}>
                          {modelOptions.map((size) => <option key={size} value={size}>{size} · ~{models[size].download}</option>)}
                        </select>
                      </label>
                      <button type="button" className="primary" onClick={() => void startBoot()}>{status === "error" ? "Retry boot" : "Boot Sooey"} <ArrowRight size={16} /></button>
                    </div>
                  </>
                )}
                {error && <p className="boot-error" role="alert">{error}</p>}
              </div>
            </div>
          </div>
        )}

        {ready && !streaming && (
          <div className="suggestions" role="group" aria-label={transcriptTurns.length ? "Suggested next prompts" : "Conversation starters"}>
            {suggestions.map((prompt) => (
              <button type="button" key={prompt} onClick={() => sendMessage(prompt)}>{prompt}</button>
            ))}
          </div>
        )}
        <form className="composer" onSubmit={submit}>
          <label className="sr-only" htmlFor="message">Message to Sooey</label>
          <span aria-hidden="true" className="prompt-char">{">"}</span>
          <input id="message" value={input} onChange={(event) => setInput(event.target.value)} maxLength={800}
            disabled={loading} autoComplete="off" enterKeyHint="send" placeholder={`Message ${channel}`} />
          {streaming ? (
            <button className="quiet" type="button" onClick={stop} disabled={stopping}><Square size={12} /> {stopping ? "Stopping…" : "Stop generating"}</button>
          ) : <button className="quiet" type="submit" disabled={loading || !input.trim()}>{loading ? "Booting…" : ready ? "Send" : "Boot & send"} <ArrowRight size={15} /></button>}
        </form>
      </section>

      {!ready && <footer><span>FICTIONAL COMPANY · TECH SATIRE</span><Link className="source-link" href="/about/" prefetch={false}>About the chat</Link><span><ArrowDown size={12} /> MODEL DOWNLOAD · ON-DEVICE CHAT</span></footer>}
      <noscript>Enable JavaScript to boot Sooey and use the terminal.</noscript>
    </main>
  );
}
