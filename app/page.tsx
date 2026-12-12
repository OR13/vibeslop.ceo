import { homeDescription, pageMetadata, siteName, siteOrigin } from "@/lib/site";
import { Standup } from "./standup";

export const metadata = pageMetadata("/", "Local AI Chatbot and Cybersecurity Satire | vibeslop.ceo", homeDescription);

const homeUrl = `${siteOrigin}/`;
const siteId = `${homeUrl}#website`;
const appData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": siteId,
      url: homeUrl,
      name: siteName,
      description: homeDescription,
      inLanguage: "en",
    },
    {
      "@type": "WebApplication",
      "@id": `${homeUrl}#chat`,
      url: homeUrl,
      name: "Sooey Super Intelligence",
      description: homeDescription,
      applicationCategory: "EntertainmentApplication",
      browserRequirements: "JavaScript, WebGPU with shader-f16, and sufficient GPU memory",
      isAccessibleForFree: true,
      inLanguage: "en",
      isPartOf: { "@id": siteId },
      featureList: ["On-device chat", "Suggested follow-up prompts", "vCon transcript download"],
    },
  ],
};

export default function Home() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(appData).replace(/</g, "\\u003c") }} />
      <Standup />
    </>
  );
}
