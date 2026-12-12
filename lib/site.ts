import type { Metadata } from "next";

export const siteName = "vibeslop.ceo";
export const siteOrigin = "https://vibeslop.ceo";
export const sourceUrl = "https://github.com/OR13/vibeslop.ceo";
export const homeDescription = "Chat with Sooey, a fictional AI security CEO, in a free IRC-style chatbot that runs in your browser. No account required.";

const socialImage = {
  url: "/media/landfill.webp",
  width: 1280,
  height: 720,
  alt: "A landfill seen from above, the backdrop for Sooey's boot screen",
};

export function pageMetadata(path: "/" | "/about/", title: string, description: string): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { type: "website", siteName, locale: "en_US", title, description, url: path, images: [socialImage] },
    twitter: { card: "summary_large_image", title, description, images: [socialImage] },
  };
}
