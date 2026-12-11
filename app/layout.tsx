import type { Metadata } from "next";
import "./globals.css";

const title = "vibeslop.ceo — Few understand Sooey Super Intelligence (SSI).";
const description = "Argue with Sooey, the fictional AI CEO of a security startup, in a browser-local IRC terminal.";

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
