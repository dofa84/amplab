import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = { title: "MES AI 어시스턴트 (컨셉 데모)", description: "입사 과제 컨셉 데모 · 판틀 공식 제품 아님" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ko">
      <head><link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css" /></head>
      <body className="antialiased">{children}</body>
    </html>
  );
}
