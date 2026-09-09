import type { Metadata, Viewport } from "next";
import "@/styles/main.css";

export const metadata: Metadata = {
  title: "Sleepa — sleep wagers, scored fairly",
  description: "Bet on beating your own Oura sleep score, not someone else's genetics.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  colorScheme: "dark",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
