"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import { Activity, ArrowDown, ArrowRight, ChevronRight, Cpu, Hash, Square, Terminal } from "lucide-react";
import { attachments, channel, models, prompts, slogans, visitorNick, type Attachment, type Model } from "@/lib/sooey";
import { BootBackdrop } from "./boot-backdrop";
import { useSooey } from "./use-sooey";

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

function ReplyAttachment({ attachment }: { attachment: Attachment }) {
  const asset = attachments[attachment];
  return (
    <figure className="attachment">
      <figcaption>{asset.title}</figcaption>
      {asset.type === "image" && <Image src={asset.src} alt={asset.title} width={960} height={640} loading="lazy" />}
      {asset.type === "video" && <video controls playsInline preload="none" poster={asset.poster} src={asset.src} aria-label={asset.title} />}
      {asset.type === "audio" && <audio controls preload="none" src={asset.src} aria-label={asset.title} />}
    </figure>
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

export function Standup() {
  const { status, stage, progress, error, topic, messages, streaming, stopping, draftReply, boot, cancelBoot, send, stop } = useSooey();
  const [model, setModel] = useState<Model>("2B");
  const [input, setInput] = useState("");
  const [bulletin, setBulletin] = useState(0);
  const [queued, setQueued] = useState(false);
  const shell = useRef<HTMLElement>(null);
  const transcript = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);
  const ready = status === "ready";
  const loading = status === "loading";
  const [acronym, slogan] = slogans[bulletin];
  const words = [...messages.filter((message) => message.generated).map((message) => message.text), draftReply]
    .join(" ").match(/\S+/g)?.length ?? 0;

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

  return (
    <main ref={shell} className={ready ? "shell session" : "shell"}>
      {!ready && (
        <>
          <header className="mast">
            <div className="wordmark"><span className="brand-mark"><Terminal size={19} aria-hidden="true" /></span> vibeslop<span className="domain">.ceo</span></div>
            <span className="local"><span className="led" /> LOCAL TERMINAL</span>
          </header>

          <section className="intro" aria-labelledby="tagline">
            <h1 id="tagline">Few understand<br />Sooey Super Intelligence <span>(SSI).</span></h1>
          </section>
        </>
      )}

      <section className="panel terminal" aria-label="IRC chat">
        <header className="panel-heading channel">
          <div className="channel-name"><Hash size={16} aria-hidden="true" /><h2 aria-label={channel}>{channel.slice(1)}</h2></div>
          <span className="topic" aria-live="polite" title={topic}>{topic}</span>
          {ready ? (
            <div className="channel-metric">
              <span className="metric-label"><Activity size={13} aria-hidden="true" /> Gross Domestic Prose</span>
              <span className="metric-value"><strong>{words.toLocaleString("en-US")}</strong> <span>words generated</span></span>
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
              {messages.map(({ id, role, text, time, attachment }) => (
                <div className={`line ${role}`} key={id}>
                  <time>{time}</time>
                  <span className="nick">{role === "assistant" ? "<@sooey>" : role === "user" ? `<${visitorNick}>` : "***"}</span>
                  <div className="message-body"><p>{text}</p>{attachment && <ReplyAttachment attachment={attachment} />}</div>
                </div>
              ))}
            </div>
            {streaming && <div className="line assistant">
              <time>{messages.at(-1)?.time}</time><span className="nick">&lt;@sooey&gt;</span>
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
                    <p>First boot downloads the model. Your chat runs on this device.</p>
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

        {ready && !messages.some(({ role }) => role === "user") && (
          <div className="suggestions" aria-label="Conversation starters">
            {prompts.map((prompt) => (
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

      {!ready && <footer><span>FICTIONAL COMPANY · TECH SATIRE</span><span><ArrowDown size={12} /> MODEL DOWNLOAD · ON-DEVICE CHAT</span></footer>}
      <noscript>Enable JavaScript to boot Sooey and use the terminal.</noscript>
    </main>
  );
}
