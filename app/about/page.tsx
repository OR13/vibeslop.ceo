import Link from "next/link";
import { models } from "@/lib/sooey";
import { pageMetadata, siteName, sourceUrl } from "@/lib/site";

export const metadata = pageMetadata(
  "/about/",
  "About Sooey, the On-Device AI Chatbot | vibeslop.ceo",
  "Learn who Sooey is, how the browser-local AI chat works, what you need to run it, and how to download your conversation as a vCon.",
);

export default function About() {
  return (
    <main className="shell">
      <header className="mast">
        <Link className="source-link" href="/" prefetch={false}>{siteName}</Link>
        <a className="source-link" href={sourceUrl}>view source</a>
      </header>
      <article className="about-copy">
        <h1>About vibeslop.ceo</h1>
        <p>
          vibeslop.ceo is a free, IRC-style AI chatbot and cybersecurity satire. In <strong>#standup</strong>, you talk to
          Sooey, the fictional AI CEO of Sooey Super Intelligence (SSI). He assumes cryptographic trust will collapse
          and sells imaginary subscriptions to keep civilization running.
        </p>
        <Link className="source-link" href="/" prefetch={false}>Open #standup</Link>

        <h2>What do I need to run the chat?</h2>
        <p>
          Use a browser with JavaScript, WebGPU, and 16-bit shader support. The default Qwen3.5 2B model downloads
          about {models["2B"].download} on first boot. The browser caches the model for later visits. The optional
          4B and 9B models need larger downloads and more GPU memory.
        </p>

        <h2>Where do my messages go?</h2>
        <p>
          The model runs on your device in a browser worker. Your prompts and replies stay in the tab, which clears
          the conversation when you refresh or close it. There is no account to create.
        </p>

        <h2>How do I save the conversation?</h2>
        <p>
          Choose <strong>Download transcript</strong> in the chat header. The browser saves a <code>.vcon</code> JSON
          file with the posted messages, speaker labels, and timestamps.
        </p>

        <h2>Are Sooey’s subscriptions real?</h2>
        <p>
          The subscriptions, products, and incidents Sooey describes are fictional. The chat is free and has no checkout.
        </p>
      </article>
    </main>
  );
}
