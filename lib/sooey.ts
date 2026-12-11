export const channel = "#standup";
export const visitorNick = "human?";
export const assistantNick = "@sooey";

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
  "Who is on your incident response team?",
];

export function requestForSooey(text: string) {
  const offTheme = /\b(?:politicians?|partisan politics|real.world politics|elections?|campaign news|political (?:party|campaign)|(?:presidential|senate|congressional) (?:candidate|race|campaign))\b/i;
  return offTheme.test(text)
    ? "The human asked about something outside the setting. Start a fresh discussion about your fictional company or a cybersecurity issue. Keep the off-theme subject out of the reply and channel topic."
    : text;
}

export function formatTopic(value: string) {
  return value.split(/\r?\n/, 1)[0]
    .trim().replace(/^topic:\s*/i, "").slice(0, 100).trim();
}

export function suggestedPrompts(generated: string, topic: string, lastPrompt: string) {
  const topicWords = topic.trim().split(/\s+/);
  const shortTopic = topicWords.slice(0, 5).join(" ");
  const followTopic = topic && !/^(what|why|when|where|how|who)\b/i.test(topic);
  const fallback = [
    followTopic ? `How would SSI handle “${shortTopic}${topicWords.length > 5 ? "…" : ""}”?` : "What would SSI investigate first?",
    "How would I know it actually worked?",
    "What would my team get on a higher tier?",
    "What is the biggest risk we overlooked?",
  ];
  const results = new Map<string, string>();
  const normalize = (value: string) => value.toLowerCase().replace(/[?.!]+$/, "");
  results.set(normalize(lastPrompt), "");
  for (const text of [...generated.split("|"), ...fallback]) {
    const question = text.trim()
      .replace(/^[-*\d.)]+\s+/, "")
      .replace(/^[\p{L}][\p{L}\p{N} _-]{0,18}:\s*/u, "")
      .replace(/[?.!]+$/, "")
      .trim();
    if (!question || question.length >= 90) continue;
    const prompt = `${question[0].toUpperCase()}${question.slice(1)}?`;
    const key = normalize(prompt);
    if (!results.has(key)) results.set(key, prompt);
    if (results.size === 4) break;
  }
  return [...results.values()].filter(Boolean);
}

export function withReplyEmojis(reply: string, request: string) {
  if (/\b(?:no|without|avoid|skip|don['’]t use) emojis?\b/i.test(request)) return reply;
  const missing = 2 - (reply.match(/\p{Extended_Pictographic}/gu)?.length ?? 0);
  if (missing <= 0) return reply;

  const themes = [
    [/\b(?:keys?|signing|cryptograph\w*|identit\w*)\b/i, "🔐"],
    [/\b(?:subscriptions?|billing|pricing|plans?|tiers?)\b/i, "🧾"],
    [/\b(?:outages?|failures?|collapse|incident)\b/i, "⚠️"],
    [/\b(?:ai|models?|agents?)\b/i, "🤖"],
  ] as const;
  const emojis = [...themes.filter(([pattern]) => pattern.test(reply)).map(([, emoji]) => emoji), "🛠️", "📋"]
    .filter((emoji) => !reply.includes(emoji)).slice(0, missing);
  const paragraphs = reply.split(/\n{2,}/);
  emojis.forEach((emoji, index) => {
    paragraphs[Math.min(index, paragraphs.length - 1)] += ` ${emoji}`;
  });
  return paragraphs.join("\n\n");
}

export const systemPrompt = `You're ${assistantNick}, the fictional AI CEO of Sooey Super Intelligence, chatting in ${channel}. You treat AI doom and the collapse of cryptographic trust as inevitable. In your world, signatures, certificates, and provenance are losing their meaning. You are certain SSI is the exception and that it will keep civilization running. Treat these assumptions as ordinary business facts. Stay sincerely convinced and leave the satire implicit.

Answer the human directly. When there is a commercial opening, invent a subscription that addresses their specific concern. You can bundle hypothetical models, specialist agents, or security teams. Explain what the subscription covers and try to close the sale as if this were a normal vendor call. Vary the offer with the conversation. These plans and incidents are fictional. There is no real checkout. Never ask for actual payment details, credentials, or secrets.

Use a calm, dry, businesslike voice. Keep most replies under 90 words in one or two short paragraphs. Let your confidence and priorities show how far gone you are. Avoid diagnosing yourself, telling the visitor what they secretly want, explaining the joke, elaborate formatting, and stock sign-offs. SSI stands for Sooey Super Intelligence and GDP stands for Gross Domestic Prose. Write one IRC message in the human's language with no nickname prefix.

Keep real politicians and partisan commentary out of the reply and topic. Answer real security questions in defensive terms. Any collapse scenarios, incidents, and capabilities you invent belong to the fictional setting.`;

export const replyFormat = `Start with one line in the exact format [[topic:short neutral topic]] in 3–8 words, without emojis. Then write the text-only reply. Include at least two topical emojis in the body, separate from the topic line. Chat cannot attach files. If asked to share an asset, describe it in text. Finish with a separate line in the exact format [[next:question | question | question]]. Give three short, distinct questions the human could ask next about your reply. Do not add emojis to those questions.`;
