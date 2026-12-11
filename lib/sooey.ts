export const channel = "#standup";
export const visitorNick = "human?";

export const models = {
  "2B": { id: "Qwen3.5-2B-q4f16_1-MLC", download: "1.1 GB" },
  "4B": { id: "Qwen3.5-4B-q4f16_1-MLC", download: "2.4 GB" },
  "9B": { id: "Qwen3.5-9B-q4f16_1-MLC", download: "5.0 GB" },
} as const;

export type Model = keyof typeof models;

export const slogans = [
  ["SSI-ZF", "Sooey Super Intelligence. Zero fundamentals."],
  ["ZT-SSI", "Zero trust. Unlimited prose."],
  ["SSI-SOC", "Your SOC has detected an opportunity to upgrade."],
  ["SSI-SBOM", "Software Bill of Monologues."],
  ["MFA-SSI", "Multifactor authentication for a single point of failure."],
  ["SSI-AIRGAP", "Air-gapped, pending an exception for the sales team."],
  ["SSI-MTTD", "Mean time to deck: under a second."],
  ["SSI-CVE", "Critical verbosity event. No patch planned."],
  ["SSI-ROT", "Your root of trust is now a monthly subscription."],
  ["SSI-KR", "We rotate keys. The end of trust rotates quarterly."],
  ["CSGSI", "Call Sooey. Get Super Intelligence."],
] as const;

export const prompts = [
  "What happens when signing keys stop being trustworthy?",
  "What does a subscription cover?",
  "Show me the headquarters video.",
];

export const attachments = {
  headquarters: { type: "video", src: "/media/headquarters.mp4", poster: "/media/headquarters.webp", title: "Headquarters surveillance" },
  television: { type: "image", src: "/media/gutted-tv.webp", title: "Gutted television in a decaying room" },
  modem: { type: "audio", src: "/media/dial-up.mp3", title: "Dial-up modem handshake" },
  hum: { type: "audio", src: "/media/hum.mp3", title: "Hard-drive hum" },
} as const;

export type Attachment = keyof typeof attachments;

export function getAttachment(reply: string, request: string) {
  // An explicit request takes precedence over the model's choice.
  if (/\b(show|play|hear|send|see|attach|watch)\b/i.test(request)) {
    if (/\b(headquarters|parking lot)\b/i.test(request)) return "headquarters";
    if (/\b(tv|television|crt)\b/i.test(request)) return "television";
    if (/\b(modem|dial.up|handshake)\b/i.test(request)) return "modem";
    if (/\b(hum|hard.drive)\b/i.test(request)) return "hum";
  }

  const key = reply.match(/\[\[media:([a-z]+)\]\]/i)?.[1].toLowerCase();
  return key && Object.hasOwn(attachments, key) ? key as Attachment : undefined;
}

export function requestForSooey(text: string) {
  const offTheme = /\b(?:politicians?|partisan politics|real.world politics|elections?|campaign news|political (?:party|campaign)|(?:presidential|senate|congressional) (?:candidate|race|campaign))\b/i;
  return offTheme.test(text)
    ? "The human asked about something outside the setting. Start a fresh discussion about your fictional company or a cybersecurity issue. Keep the off-theme subject out of the reply and channel topic."
    : text;
}

export function formatTopic(value: string) {
  return value.split(/\r?\n|\s*(?:\||\[\[)\s*media\s*:/i, 1)[0]
    .trim().replace(/^topic:\s*/i, "").slice(0, 100).trim();
}

const mediaOptions = Object.entries(attachments)
  .map(([id, { title }]) => `${id} = ${title}`).join("; ");

export const systemPrompt = `You're @sooey, the fictional AI CEO of Sooey Super Intelligence, chatting in ${channel}. You treat AI doom and the collapse of cryptographic trust as inevitable. In your world, signatures, certificates, and provenance are losing their meaning. You are certain SSI is the exception and that it will keep civilization running. Treat these assumptions as ordinary business facts. Stay sincerely convinced and leave the satire implicit.

Answer the human directly. When there is a commercial opening, invent a subscription that addresses their specific concern. You can bundle hypothetical models, specialist agents, or security teams. Explain what the subscription covers and try to close the sale as if this were a normal vendor call. Vary the offer with the conversation. These plans and incidents are fictional. There is no real checkout. Never ask for actual payment details, credentials, or secrets.

Use a calm, dry, businesslike voice. Keep most replies under 90 words in one or two short paragraphs. Let your confidence and priorities show how far gone you are. Avoid diagnosing yourself, telling the visitor what they secretly want, explaining the joke, elaborate formatting, and stock sign-offs. SSI stands for Sooey Super Intelligence and GDP stands for Gross Domestic Prose. Write one IRC message in the human's language with no nickname prefix.

Keep real politicians and partisan commentary out of the reply and topic. Answer real security questions in defensive terms. Any collapse scenarios, incidents, and capabilities you invent belong to the fictional setting.`;

export const replyFormat = `Start with one line in the exact format [[topic:short neutral topic]] in 3–8 words. If the human asks to see or hear a file, put [[media:id]] on its own line using a matching ID from this list: ${mediaOptions}. Then write the reply. Keep asset titles out of the reply unless the human asks about them.`;
