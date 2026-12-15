import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { Nav } from "@/components/nav";
import { accentShades } from "@/lib/company/accent";
import { getBranding } from "@/lib/settings";
import "./globals.css";

// Self-hosted by next/font: downloaded at build time, so the browser never calls Google.
const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

// Every page shows the company name, logo and colour from settings, read on each request.
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { name } = await getBranding();
  return {
    title: name ? `${name} CRM` : "CRM",
    description: name ? `Clients, projects and invoices for ${name}` : "Clients, projects and invoices",
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const { accent } = await getBranding();
  const { hover, link, sidebar, panel, panelEdge } = accentShades(accent);
  return (
    <html
      lang="en"
      className={`${inter.variable} h-full antialiased`}
      // The company colour, used by the classes in globals.css.
      style={
        {
          "--accent": accent,
          "--accent-hover": hover,
          "--accent-link": link,
          "--accent-sidebar": sidebar,
          "--accent-panel": panel,
          "--accent-panel-edge": panelEdge,
        } as React.CSSProperties
      }
    >
      {/* Side menu on laptop screens; on a phone, a top bar with a Menu button. */}
      <body className="flex min-h-full flex-col font-sans text-sm leading-normal md:flex-row">
        <Nav />
        <main className="min-w-0 flex-1 p-4 md:px-8 md:py-6">
          <div className="mx-auto w-full max-w-6xl">{children}</div>
        </main>
      </body>
    </html>
  );
}
