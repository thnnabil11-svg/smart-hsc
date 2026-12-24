'use client'

import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft, ChevronLeft, ChevronRight, Download, ExternalLink,
  Maximize, Minus, Plus,
} from 'lucide-react'

const bn = (n: number) => String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[+d])

// Mobile-friendly PDF.js viewer (2026-12-24): Android Chrome's native
// iframe/object PDF viewer is unreliable, so pages render to canvas
// here — touch scroll, pinch/button/double-tap zoom, page progress,
// prev/next, resume where the student left off. PDF.js is dynamically
// imported ONLY on this route, so the home page bundle stays fast.
// The PDF streams straight from Cloudflare R2 via a short-lived
// presigned URL with range requests; nothing proxies through Vercel.
export default function PdfViewer({ title, viewUrl, downloadUrl }: {
  title: string; viewUrl: string; downloadUrl: string
}) {
  const pagesRef = useRef<HTMLDivElement>(null)
  const [zoom, setZoom] = useState(1)
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [downloading, setDownloading] = useState(false)
  const [resumed, setResumed] = useState(0)
  const zoomRef = useRef(zoom)
  zoomRef.current = zoom
  const renderRef = useRef<(() => void) | null>(null)
  const clampZoom = (value: number) => Math.min(3, Math.max(1, value))
  const storageKey = `smart-hsc-pdf-page:${title}`

  function scrollToPage(num: number, smooth = true) {
    const host = pagesRef.current
    const target = host?.children[num - 1] as HTMLElement | undefined
    if (!target) return
    const top = target.getBoundingClientRect().top + window.scrollY - 76
    window.scrollTo({ top, behavior: smooth ? 'smooth' : 'auto' })
  }

  useEffect(() => {
    let cancelled = false
    let observer: IntersectionObserver | undefined
    let pageObserver: IntersectionObserver | undefined
    ;(async () => {
      try {
        const pdfjs = await import('pdfjs-dist')
        pdfjs.GlobalWorkerOptions.workerSrc = new URL(
          'pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url,
        ).toString()
        const doc = await pdfjs.getDocument({ url: viewUrl }).promise
        if (cancelled) return
        setTotal(doc.numPages)
        const host = pagesRef.current
        if (!host) return
        host.replaceChildren()
        const rendered = new Map<number, number>() // page -> zoom rendered at
        const renderPage = async (num: number) => {
          const atZoom = zoomRef.current
          if (rendered.get(num) === atZoom) return
          rendered.set(num, atZoom)
          const pdfPage = await doc.getPage(num)
          const base = pdfPage.getViewport({ scale: 1 })
          const width = Math.min(host.clientWidth, 900)
          const scale = (width / base.width) * atZoom *
            Math.min(window.devicePixelRatio || 1, 2)
          const viewport = pdfPage.getViewport({ scale })
          const wrap = host.children[num - 1] as HTMLElement | undefined
          if (!wrap || cancelled) return
          let canvas = wrap.querySelector('canvas')
          if (!canvas) {
            canvas = document.createElement('canvas')
            canvas.className =
              'block h-auto w-full rounded-lg bg-white shadow-[0_10px_36px_rgba(13,84,73,0.16)] ring-1 ring-black/5'
            wrap.replaceChildren(canvas)
          }
          canvas.width = Math.floor(viewport.width)
          canvas.height = Math.floor(viewport.height)
          const context = canvas.getContext('2d')
          if (!context) return
          await pdfPage.render({ canvas, canvasContext: context, viewport }).promise
            .catch(() => { rendered.delete(num) })
        }
        // Placeholders first (correct aspect), render lazily near viewport.
        for (let num = 1; num <= doc.numPages; num++) {
          const pdfPage = await doc.getPage(num)
          const base = pdfPage.getViewport({ scale: 1 })
          const wrap = document.createElement('div')
          wrap.dataset.page = String(num)
          wrap.className = 'relative mx-auto w-full max-w-[900px]'
          wrap.style.aspectRatio = `${base.width} / ${base.height}`
          wrap.innerHTML =
            `<div class="grid h-full animate-pulse place-items-center rounded-lg bg-white/70 text-sm font-medium text-muted shadow-sm ring-1 ring-black/5">পৃষ্ঠা ${bn(num)} লোড হচ্ছে…</div>` +
            `<span class="pointer-events-none absolute right-2.5 bottom-2.5 rounded-full bg-brand/85 px-2.5 py-0.5 text-xs font-bold text-white" style="letter-spacing:0">${bn(num)}</span>`
          host.appendChild(wrap)
        }
        if (cancelled) return
        setLoading(false)
        observer = new IntersectionObserver((entries) => {
          for (const entry of entries)
            if (entry.isIntersecting)
              void renderPage(Number((entry.target as HTMLElement).dataset.page))
        }, { rootMargin: '1200px 0px' })
        pageObserver = new IntersectionObserver((entries) => {
          for (const entry of entries)
            if (entry.isIntersecting) {
              const num = Number((entry.target as HTMLElement).dataset.page)
              setPage(num)
              try { localStorage.setItem(storageKey, String(num)) } catch { /* private mode */ }
            }
        }, { rootMargin: '-40% 0px -55% 0px' })
        for (const child of Array.from(host.children)) {
          observer.observe(child)
          pageObserver.observe(child)
        }
        renderRef.current = () => {
          for (const child of Array.from(host.children)) {
            const rect = child.getBoundingClientRect()
            if (rect.bottom > -1200 && rect.top < window.innerHeight + 1200)
              void renderPage(Number((child as HTMLElement).dataset.page))
          }
        }
        // Resume where the student left off last time.
        try {
          const saved = Number(localStorage.getItem(storageKey))
          if (saved > 1 && saved <= doc.numPages) {
            setResumed(saved)
            requestAnimationFrame(() => scrollToPage(saved, false))
            setTimeout(() => setResumed(0), 4000)
          }
        } catch { /* private mode */ }
      } catch {
        if (!cancelled) {
          setLoading(false)
          setError('PDFটি এখানে খোলা যাচ্ছে না। ডাউনলোড করে পড়ো, অথবা নতুন ট্যাবে খোলো।')
        }
      }
    })()
    return () => { cancelled = true; observer?.disconnect(); pageObserver?.disconnect() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewUrl])

  // Re-render visible pages sharper after zoom settles.
  useEffect(() => {
    const timer = setTimeout(() => renderRef.current?.(), 250)
    return () => clearTimeout(timer)
  }, [zoom])

  // Keyboard: arrows / space move between pages.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === 'PageDown')
        scrollToPage(Math.min(total, page + 1))
      if (e.key === 'ArrowLeft' || e.key === 'PageUp')
        scrollToPage(Math.max(1, page - 1))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, total])

  // Pinch zoom (two-finger) on the page column.
  const pinch = useRef<{ distance: number; zoom: number } | null>(null)

  // One-click download: fetch the PDF from R2 (CORS allows it) and
  // save it via a blob URL, so a single tap downloads the file
  // instead of opening it in the browser's own PDF viewer first.
  async function download() {
    if (downloading) return
    setDownloading(true)
    try {
      const response = await fetch(downloadUrl)
      if (!response.ok) throw new Error('download failed')
      const blob = await response.blob()
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `${title.replace(/[^\w\u0980-\u09FF. -]+/g, '_')}.pdf`
      document.body.append(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(url), 10000)
    } catch {
      window.location.href = downloadUrl
    } finally {
      setDownloading(false)
    }
  }

  // Progress shown in 4% steps (Tanvir's request 2026-12-24: the
  // Hind Siliguri ১ glyph renders poorly, so it should appear less).
  const progress = total > 0
    ? Math.min(100, Math.round(((page / total) * 100) / 4) * 4) : 0
  const toolButton =
    'grid size-10 shrink-0 place-items-center rounded-full border border-line bg-surface text-brand transition active:scale-95 disabled:opacity-40'

  return (
    <div className="mx-auto max-w-5xl px-3 pb-28 sm:px-5">
      <header className="sticky top-0 z-20 -mx-3 border-b border-line bg-paper/95 backdrop-blur sm:-mx-5">
        <div className="flex items-center gap-2 px-3 py-2.5 sm:px-5">
          <button type="button" aria-label="ফিরে যাও" className={toolButton}
            onClick={() => window.history.back()}>
            <ArrowLeft size={19} />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate leading-tight font-bold text-brand">{title}</h1>
            {total > 0 && (
              <p className="text-xs font-medium text-muted">
                পৃষ্ঠা <span className="tracking-normal">{bn(page)} / {bn(total)}</span> · <span className="tracking-normal">{bn(progress)}%</span> পড়া হয়েছে
              </p>
            )}
          </div>
          <button type="button" onClick={() => void download()} disabled={downloading}
            className="primary shrink-0 px-4! py-2.5! disabled:opacity-60">
            <Download size={17} /> {downloading ? 'নামছে…' : 'ডাউনলোড'}
          </button>
        </div>
        <div className="h-1 bg-brand/10" role="progressbar" aria-valuenow={progress}
          aria-valuemin={0} aria-valuemax={100} aria-label="পড়ার অগ্রগতি">
          <div className="h-full bg-brand transition-all duration-300"
            style={{ width: `${progress}%` }} />
        </div>
      </header>

      {resumed > 0 && (
        <p role="status"
          className="fixed top-20 left-1/2 z-30 -translate-x-1/2 rounded-full bg-brand px-4 py-2 text-sm font-semibold whitespace-nowrap text-white shadow-lg">
          যেখানে থেমেছিলে, পৃষ্ঠা <span className="tracking-normal">{bn(resumed)}</span> থেকে শুরু হলো
        </p>
      )}

      {loading && (
        <div role="status" className="mx-auto max-w-[900px] pt-5">
          <div className="grid aspect-[1/1.414] animate-pulse place-items-center rounded-lg bg-white/70 font-medium text-muted shadow-sm ring-1 ring-black/5">
            PDF লোড হচ্ছে…
          </div>
        </div>
      )}
      {error && (
        <div role="alert" className="panel mx-auto my-10 max-w-md p-6 text-center">
          <p className="mb-5">{error}</p>
          <div className="flex flex-wrap justify-center gap-3">
            <button type="button" onClick={() => void download()} disabled={downloading}
              className="primary disabled:opacity-60">
              <Download size={17} /> {downloading ? 'নামছে…' : 'ডাউনলোড'}
            </button>
            <a href={viewUrl} target="_blank" rel="noopener noreferrer"
              className="flex items-center gap-2 rounded-xl border border-brand/30 px-4 py-2.5 font-semibold text-brand">
              নতুন ট্যাবে খোলো <ExternalLink size={16} />
            </a>
          </div>
        </div>
      )}

      <div className="overflow-x-auto pt-5"
        style={{ touchAction: 'pan-x pan-y' }}
        onDoubleClick={() => setZoom((z) => (z > 1 ? 1 : 2))}
        onTouchStart={(e) => {
          if (e.touches.length === 2) {
            const [a, b] = [e.touches[0], e.touches[1]]
            pinch.current = {
              distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
              zoom: zoomRef.current,
            }
          }
        }}
        onTouchMove={(e) => {
          if (e.touches.length === 2 && pinch.current) {
            const [a, b] = [e.touches[0], e.touches[1]]
            const distance = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)
            setZoom(clampZoom(pinch.current.zoom * distance / pinch.current.distance))
          }
        }}
        onTouchEnd={() => { pinch.current = null }}>
        <div ref={pagesRef} className="grid gap-5"
          style={{ width: `${zoom * 100}%`, maxWidth: zoom > 1 ? 'none' : undefined }} />
      </div>

      {total > 0 && !error && (
        <p className="pt-7 text-center text-sm text-muted">
          {page >= total
            ? 'শেষ পৃষ্ঠা — পড়া শেষ হলে ফিরে গিয়ে Progress আপডেট করো।'
            : 'পড়া শেষে আগের পৃষ্ঠায় ফিরে Progress আপডেট করো।'}
        </p>
      )}

      {total > 0 && (
        <nav aria-label="PDF নিয়ন্ত্রণ"
          className="fixed bottom-4 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-line bg-surface/95 p-1.5 shadow-[0_12px_36px_rgba(13,84,73,0.22)] backdrop-blur">
          <button type="button" aria-label="আগের পৃষ্ঠা" disabled={page <= 1}
            className={toolButton} onClick={() => scrollToPage(page - 1)}>
            <ChevronLeft size={19} />
          </button>
          <span className="min-w-16 text-center text-sm font-bold text-brand">
            <span className="tracking-normal">{bn(page)} / {bn(total)}</span>
          </span>
          <button type="button" aria-label="পরের পৃষ্ঠা" disabled={page >= total}
            className={toolButton} onClick={() => scrollToPage(page + 1)}>
            <ChevronRight size={19} />
          </button>
          <span className="mx-0.5 h-6 w-px bg-line" />
          <button type="button" aria-label="ছোট করো" disabled={zoom <= 1}
            className={toolButton}
            onClick={() => setZoom((z) => clampZoom(Math.round((z - 0.25) * 4) / 4))}>
            <Minus size={18} />
          </button>
          <span className="min-w-12 text-center text-sm font-bold text-brand">
            <span className="tracking-normal">{bn(Math.round(zoom * 100))}%</span>
          </span>
          <button type="button" aria-label="বড় করো" disabled={zoom >= 3}
            className={toolButton}
            onClick={() => setZoom((z) => clampZoom(Math.round((z + 0.25) * 4) / 4))}>
            <Plus size={18} />
          </button>
          <button type="button" aria-label="আসল আকারে ফিরো" disabled={zoom === 1}
            className={toolButton} onClick={() => setZoom(1)}>
            <Maximize size={17} />
          </button>
        </nav>
      )}
    </div>
  )
}
