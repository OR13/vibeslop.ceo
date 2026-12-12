"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Pause, Play } from "lucide-react";

const clip = "/media/landfill-v1.mp4";
const motionQuery = "(prefers-reduced-motion: reduce)";

function subscribeToMotion(onChange: () => void) {
  const media = window.matchMedia(motionQuery);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

async function loadClip(signal: AbortSignal) {
  const cache = await window.caches?.open("sooey-boot-media").catch(() => undefined);
  const cached = await cache?.match(clip).catch(() => undefined);
  if (cached) return cached.blob();

  const response = await fetch(clip, { signal, priority: "low" });
  if (!response.ok) throw new Error(`Boot video HTTP ${response.status}`);
  if (cache) void cache.put(clip, response.clone()).catch(() => {});
  return response.blob();
}

export function BootBackdrop() {
  const reducedMotion = useSyncExternalStore(subscribeToMotion, () => window.matchMedia(motionQuery).matches, () => true);
  const [override, setOverride] = useState<boolean>();
  const [source, setSource] = useState<string>();
  const [failed, setFailed] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const wantsMotion = override ?? !reducedMotion;
  const shouldLoad = override !== undefined || !reducedMotion;

  useEffect(() => {
    if (!shouldLoad) return;
    const controller = new AbortController();
    let objectUrl: string | undefined;

    function start() {
      void loadClip(controller.signal).then((blob) => {
        if (controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(blob);
        setSource(objectUrl);
      }).catch(() => {
        if (!controller.signal.aborted) setSource(clip);
      });
    }

    if (document.readyState === "complete") start();
    else window.addEventListener("load", start, { once: true });

    return () => {
      window.removeEventListener("load", start);
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [shouldLoad]);

  useEffect(() => {
    const media = video.current;
    if (!media || !source) return;
    if (!wantsMotion) {
      media.pause();
      return;
    }
    void media.play().catch((error: DOMException) => {
      if (error.name === "NotAllowedError") setOverride(false);
    });
  }, [source, wantsMotion]);

  return (
    <>
      <div className="boot-backdrop" aria-hidden="true">
        {source && <video ref={video} src={source} muted loop playsInline onError={() => setFailed(true)} />}
      </div>
      {!failed && (
        <button className="boot-motion quiet" type="button" onClick={() => setOverride(!wantsMotion)}>
          {wantsMotion ? <Pause size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
          {wantsMotion ? "Pause video" : "Play video"}
        </button>
      )}
    </>
  );
}
