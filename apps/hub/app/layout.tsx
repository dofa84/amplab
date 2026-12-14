import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AMPLAB 벤더 API 허브",
  description: "MES 벤더 연동 허브 (입사 과제 데모)",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ko">
      <body className="antialiased">{children}</body>
    </html>
  );
}
