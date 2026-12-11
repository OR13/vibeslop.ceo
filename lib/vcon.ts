import { assistantNick, channel, visitorNick } from "./sooey";

export type TranscriptTurn = {
  role: "user" | "assistant";
  text: string;
  sentAt: string;
};

export function createTranscriptVCon(turns: readonly TranscriptTurn[], topic: string) {
  if (!turns.length) return null;

  return {
    vcon: "0.5.0",
    uuid: crypto.randomUUID(),
    created_at: new Date().toISOString(),
    subject: topic ? `${channel} · ${topic}` : channel,
    parties: [
      { name: visitorNick, type: "person", validation: "none" },
      { name: assistantNick, type: "bot", validation: "none" },
    ],
    dialog: turns.map(({ role, text, sentAt }) => ({
      type: "text",
      start: sentAt,
      parties: [role === "user" ? 0 : 1],
      mediatype: "text/plain; charset=UTF-8",
      encoding: "none",
      body: text,
    })),
    sessions: [{
      start: turns[0].sentAt,
      parties: [0, 1],
      dialog: turns.map((_, index) => index),
    }],
  };
}
