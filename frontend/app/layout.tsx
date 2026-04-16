import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Pricing Simulator",
  description: "Interactive dashboard for pricing simulations",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="bg-app text-slate-950 antialiased dark:text-slate-50" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
