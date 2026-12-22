import React from "react"
import type { Metadata } from "next"
import "./styles.css"

// Static metadata only. The Figma Make custom-script injection feature
// (arbitrary head/body HTML from site.json) and analytics injection were
// removed in the 2026-12-16 security pass: nothing user- or file-editable
// is rendered as raw HTML/script anymore. The only inline script is the
// fixed theme bootstrap below (allowed by the CSP in next.config.ts).
export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000",
  ),
  title: "Smart HSC | মানবিক বিভাগ",
  description:
    "বাংলাদেশের HSC ২০২৭ ও ২০২৮ মানবিক বিভাগের শিক্ষার্থীদের বই, অধ্যায় ও পড়ার অগ্রগতি এক জায়গায় গুছিয়ে রাখতে সাহায্য করে।",
  robots: { follow: false, index: false },
  icons: { icon: "/favicon.svg" },
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="bn" data-theme="light" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `
          try {
            if (localStorage.getItem('smart-hsc-theme') === 'dark')
              document.documentElement.dataset.theme = 'dark';
          } catch {}
        ` }} />
      </head>
      <body className="min-h-screen bg-paper text-ink antialiased">
        <div id="root" tabIndex={-1}>
          {children}
        </div>
      </body>
    </html>
  )
}
