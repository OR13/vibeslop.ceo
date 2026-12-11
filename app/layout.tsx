import type { Metadata, Viewport } from "next";
import "./globals.css";

const title = "vibeslop.ceo — Few understand Sooey Super Intelligence (SSI).";
const description = "An on-device IRC chat with Sooey, a fictional security CEO preparing for a collapse of digital trust.";

export const viewport: Viewport = {
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
};

export const metadata: Metadata = {
  title,
  description,
  metadataBase: new URL("https://vibeslop.ceo"),
  alternates: { canonical: "/" },
  openGraph: { title, description, url: "/", type: "website", images: ["/media/landfill.webp"] },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
