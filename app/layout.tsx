import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import "./globals.css";

const description =
  "A picture-first lunchtime kindness tracker for elementary classrooms.";

export async function generateMetadata(): Promise<Metadata> {
  const requestHeaders = await headers();
  const forwardedHost = requestHeaders.get("x-forwarded-host");
  const directHost = requestHeaders.get("host");
  const candidateHost = (forwardedHost ?? directHost ?? "localhost:3000").split(",")[0].trim();
  const safeHost = /^[a-z0-9.-]+(?::\d+)?$/iu.test(candidateHost)
    ? candidateHost
    : "localhost:3000";
  const forwardedProtocol = requestHeaders.get("x-forwarded-proto")?.split(",")[0].trim();
  const protocol = forwardedProtocol === "http" || forwardedProtocol === "https"
    ? forwardedProtocol
    : safeHost.startsWith("localhost")
      ? "http"
      : "https";
  const metadataBase = new URL(`${protocol}://${safeHost}`);

  return {
    metadataBase,
    title: {
      default: "Lunch Stars",
      template: "%s · Lunch Stars",
    },
    description,
    applicationName: "Lunch Stars",
    robots: {
      index: false,
      follow: false,
    },
    openGraph: {
      type: "website",
      title: "Lunch Stars",
      description,
      images: [{ url: new URL("/og.png", metadataBase), width: 1717, height: 916, alt: "Lunch Stars classroom leaderboard" }],
    },
    twitter: {
      card: "summary_large_image",
      title: "Lunch Stars",
      description,
      images: [new URL("/og.png", metadataBase)],
    },
  };
}

export const viewport: Viewport = {
  themeColor: "#ffffff",
  colorScheme: "light",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
