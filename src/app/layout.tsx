import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Tóquio — Agente Financeira IA",
  description:
    "Assistente financeira pessoal com Open Finance (Meu Pluggy), controle de dívidas, metas e inteligência multimodal Gemini.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Tóquio IA",
  },
};

export const viewport: Viewport = {
  themeColor: "#060B14",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" className="dark">
      <body className="min-h-screen antialiased font-sans">
        {children}
      </body>
    </html>
  );
}
