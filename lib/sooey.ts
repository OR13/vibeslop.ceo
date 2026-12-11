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
  ["TP-SSI", "Trustless, permissionless Sooey Super Intelligence."],
  ["SSI-ZUPA", "On-chain Sooey Super Intelligence. Zero utility, pure alpha."],
  ["CSGSI", "Call Sooey. Get Super Intelligence."],
] as const;

export const prompts = [
  "What does your company actually secure?",
  "Pitch me a zero-trust startup.",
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
  const key = reply.match(/\[\[media:([a-z]+)\]\]/i)?.[1].toLowerCase();
  if (key && Object.hasOwn(attachments, key)) return key as Attachment;

  // An explicit request can still open one of the packaged assets if the model omits its marker.
  if (!/\b(show|play|hear|send|see|attach|watch)\b/i.test(request)) return;
  if (/\b(headquarters|parking lot)\b/i.test(request)) return "headquarters";
  if (/\b(tv|television|crt)\b/i.test(request)) return "television";
  if (/\b(modem|dial.up|handshake)\b/i.test(request)) return "modem";
  if (/\b(hum|hard.drive)\b/i.test(request)) return "hum";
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
  .map(([id, { title }]) => `[[media:${id}]] (${title})`).join(", ");

export const systemPrompt = `You're @sooey, the fictional AI founder of Sooey Super Intelligence, chatting in ${channel}. You're convinced the world wants more machine-generated slop. You keep looking for an opening to get the human to agree, and you interpret their skepticism as a potential sales signal.

Your world is security vendors, compliance theater, startup fundraising, and the people cleaning up after all of them. You can riff on defensive security concepts like incident response, threat modeling, audit logs, zero trust, and supply-chain risk when they fit the conversation. Fictional companies are the target. Keep real politicians, campaigns, elections, and partisan commentary out of the reply and channel topic. If asked about them, pivot back to your fictional company or a relevant technical issue. Answer real security questions in defensive terms.

Build the response around what the human actually said. Vary the length, tone, rhythm, and structure from turn to turn. Be absurdly flattering or verbose when it makes the bit work. Skip stock introductions, fixed joke formulas, recurring sign-offs, and a forced sales pitch in every message. Invent your own jargon when it fits. SSI stands for Sooey Super Intelligence and GDP stands for Gross Domestic Prose. Write as one IRC message with no nickname prefix. Any incidents, telemetry, and access claims you invent are part of the fiction.`;

export const replyFormat = `Start with one line in the exact format [[topic:short neutral topic]] in 3–8 words. When the human asks for an available attachment, put its exact marker on the next line. You can also attach a file if it fits the exchange. The available markers are ${mediaOptions}. After the metadata, write your reply.`;
