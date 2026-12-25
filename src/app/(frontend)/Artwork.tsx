import { HERO_IMAGE } from './hero-image'

export function Emblem() {
  return (
    <svg viewBox="0 0 46 42" className="w-9 sm:w-11" aria-hidden="true">
      <circle cx="23" cy="7" r="5.5" fill="#ed9241" />
      <path d="M2 12c8 0 15 4 21 11 6-7 13-11 21-11v20c-9 .5-15 3-21 8-6-5-12-7.5-21-8Z" fill="#064e45" />
      <path d="M8 5c7 1 12 6 15 12 3-6 8-11 15-12v21c-7 1-12 4-15 9-3-5-8-8-15-9Z" fill="#13937b" stroke="white" strokeWidth="2" />
      <path d="M23 18v17" stroke="white" strokeWidth="2" />
    </svg>
  )
}

// Profile illustration: boy (original) and girl in the same style,
// colours and mature friendly look — long hair, no assumed dress code
// beyond the shared green top with white collar.
export function Reader({ variant = 'boy' }: { variant?: 'boy' | 'girl' }) {
  const girl = variant === 'girl'
  return (
    <svg viewBox="0 0 48 48" className="size-full rounded-full bg-[#ffdc98]" aria-hidden="true">
      {girl && <path fill="#27282c" d="M9 42c-2-10-1-24 4-31 4-6 18-6 22 0 5 7 6 21 4 31-3 2-7 1-9-2V24H18v16c-2 3-6 4-9 2Z" />}
      <path fill="#0d6e5d" d="M4 50q3-14 20-14t20 14" />
      <path fill="#f2a66c" d="M19 29h10v10q-5 6-10 0Z" />
      {girl ? (
        <path fill="#27282c" d="M11 24C9 14 14 6 24 6s15 8 13 18l-3-8q-4 1-7-4-5 5-13 5Z" />
      ) : (
        <path fill="#27282c" d="M10 25C7 17 8 9 15 8c3-8 20-5 21 3 5 1 5 8 2 14Z" />
      )}
      <path fill="#ffbd86" d="M12 21q-6-2-4 4 1 3 5 3c2 12 21 12 22 0q5-1 5-5 0-3-4-2l-1-5q-4 0-6-5-6 6-16 6Z" />
      {girl && <path fill="#27282c" d="M12 20c1-7 6-11 12-11s11 4 12 11l-2-5q-4 1-7-4-5 5-13 5Z" />}
      <g stroke="#27282c" fill="none" strokeWidth="1.6">
        <circle cx="18" cy="23" r="5" /><circle cx="30" cy="23" r="5" />
        <path d="M23 23h2m-4 7q3 3 6 0" strokeLinecap="round" />
        <path d="M18 22v2m12-2v2" strokeWidth="2.3" />
        {girl && <path d="m13.5 19.5-2-1.5m23 1.5 2-1.5" strokeWidth="1.4" strokeLinecap="round" />}
      </g>
      <path d="m18 37 6 6-5 2-4-7m15-1-6 6 5 2 4-7" fill="white" />
    </svg>
  )
}

export function Riverside() {
  return (
    <div aria-hidden="true" className="absolute inset-0 overflow-hidden">
      <div className="absolute right-0 bottom-0 aspect-[3] w-[max(100%,620px)] max-[699px]:max-w-[640px] min-[700px]:bottom-auto min-[700px]:top-1/2 min-[700px]:w-[max(90%,1020px)] min-[700px]:-translate-y-1/2 min-[700px]:[mask-image:linear-gradient(to_right,transparent_22%,black_48%)] min-[700px]:max-[1020px]:translate-x-[max(0px,calc(340px-33vw))]">
        <div className="absolute inset-0 bg-cover bg-center opacity-[0.42] [filter:url(#daylight)] dark:[filter:url(#moonlight)]" style={{ backgroundImage: `url(${HERO_IMAGE})` }} />
        <div className="absolute inset-0 bg-[#eefaf3] opacity-25 mix-blend-soft-light dark:hidden" />
        <svg viewBox="0 0 1920 640" className="relative size-full mix-blend-multiply dark:mix-blend-normal">
          <defs>
            <filter id="moonlight" colorInterpolationFilters="sRGB">
              <feComponentTransfer>
                <feFuncR type="table" tableValues=".01 .03 .06 .13 .21 .58" />
                <feFuncG type="table" tableValues=".04 .09 .18 .27 .31 .46" />
                <feFuncB type="table" tableValues=".09 .18 .31 .42 .46 .67" />
              </feComponentTransfer>
            </filter>
            <filter id="daylight" colorInterpolationFilters="sRGB">
              <feComponentTransfer>
                <feFuncR type="table" tableValues=".02 .15 .36 .60 .83 .95" />
                <feFuncG type="table" tableValues=".04 .19 .40 .61 .84 .98" />
                <feFuncB type="table" tableValues=".04 .18 .37 .58 .81 .96" />
              </feComponentTransfer>
            </filter>
          </defs>
          <circle className="dark:hidden" fill="#e3f5e9" cx="957" cy="163" r="88" />
          <g className="hidden dark:block" fill="#fff1c9">
            <path d="M985 84a80 80 0 1 0 45 124 76 76 0 0 1-45-124Z" />
            {[[811,90],[1060,128],[1140,72],[1215,180],[751,213],[994,142],[1280,84]].map(([x,y]) => (
              <path key={x} transform={`translate(${x} ${y})`} d="M0-9 2-2 8 0 2 2 0 9-2 2-8 0-2-2Z" />
            ))}
          </g>
          <g fill="#254337" className="dark:hidden">
            <path d="M797 141q16-2 26 9 6-14 25-17-16 6-24 24-11-13-27-16Z" />
            <path d="M740 193q13-3 24 4 6-8 17-9-11 5-16 14-13-7-25-9Z" />
            <path d="M851 192q13 0 19 8 6-10 21-11-14 5-21 17-7-10-19-14Z" />
          </g>
        </svg>
      </div>
      <div className="absolute inset-0 bg-linear-to-b from-skyline from-52% to-transparent to-67% min-[700px]:hidden" />
      <div className="absolute inset-0 hidden bg-linear-to-r from-skyline from-39% to-transparent to-62% min-[700px]:max-[940px]:block" />
    </div>
  )
}

export function Desk() {
  return (
    <svg aria-hidden="true" viewBox="0 0 220 244" className="pointer-events-none absolute right-0 bottom-0 w-[43%] max-w-[202px]">
      <ellipse cx="133" cy="216" rx="116" ry="11" fill="#abcfc1" opacity=".5" />
      <g stroke="#194e43" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round">
        <path fill="#65af8e" d="M166 141C101 88 154 64 136 36q43 23 30 105Z" />
        <path fill="#197864" d="M170 141q-35-52 28-123 12 58-28 123Z" />
        <path fill="#8fc59b" d="M177 135q-5-66 52-75-36 34-52 75Z" />
        <path fill="none" d="M147 63q17 46 23 79 0-49 21-103m-17 70q17-31 35-38" />
        <path fill="#ffbd62" d="m145 124 63-5-5 64-43 5Z" />
        <path fill="#f29a47" d="m143 120 69-6 1 11-69 6Z" />
        <path fill="none" d="m179 133-1 31m10-32-1 28m10-29-1 28" />
        <path fill="#216d63" d="m30 188 94-24 91 13-10 27-99 18-76-14q-8-10 0-20Z" />
        <path fill="#fff5d9" d="m106 201 106-21q-6 10-3 20l-104 19q-6-9 1-18Z" />
        <path fill="#32967d" d="m30 188 103-23 82 12-110 23Z" />
        <path fill="none" stroke="#e1bd68" d="M40 193q-4 5 0 12m5-11q-4 6 0 12m45-3q-3 6 0 11" />
        <g transform="rotate(-6 119 171)">
          <path fill="#ec8053" d="M45 158l88-17 67 17v23l-84 16-73-18Z" />
          <path fill="#fff5d9" d="m45 161 70 17q-5 6-1 16l-68-17q-5-7-1-16Z" />
          <path fill="#ffa071" d="m44 158 90-17 68 15-85 20Z" />
          <path fill="none" stroke="#ffe9aa" d="m181 166 1 12m4-13 1 12m-55-1 1 13" />
        </g>
        <path fill="#154c47" d="m56 123 58-13 76 12-3 23-70 17-61-17q-6-13 0-22Z" />
        <path fill="#fff9e6" d="m119 143 70-17q-5 7-2 15l-69 18q-4-8 1-16Z" />
        <path fill="#4c9a87" d="m56 123 70-15 64 14-73 18Z" />
        <path fill="#ffc050" d="m137 145 14-3 1 29-8-6-6 8Z" />
        <path stroke="#f7cd78" d="M68 132v10m5-9v10m10-6 17 4" />
        <path fill="#f9b741" d="m48 117 58-36 5 8-59 36-15 3Z" />
        <path fill="#fff0c2" d="m48 117 4 8-15 3Z" />
        <path fill="#ed8062" d="m100 85 8-5q6 0 5 7l-8 6Z" />
      </g>
    </svg>
  )
}

export function StatIcon({ index }: { index: number }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 56 56" className="size-10 shrink-0 sm:size-12" stroke="#20473f" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {index === 0 ? (
        <g transform="rotate(-6 28 28)">
          <rect x="6" y="12" width="12" height="37" rx="2" fill="#f6ab61" />
          <rect x="18" y="6" width="11" height="43" rx="2" fill="#76bda7" />
          <path d="M6 19h12m-12 4h12M6 42h12m0-29h11M18 39h11m-11 4h11" />
          <g transform="rotate(-15 42 47)">
            <rect x="38" y="13" width="12" height="36" rx="2" fill="#f6d689" />
            <path d="M38 20h12M38 39h12m-12 4h12" />
          </g>
        </g>
      ) : index === 1 ? (
        <g>
          <path fill="#89babe" d="M3 14q12-3 25 5 13-8 25-5v31q-13-3-25 4-12-7-25-4Z" />
          <path fill="#fff4d8" d="M7 9q12-1 21 6 10-7 21-6v31q-10-1-21 6-10-7-21-6Z" />
          <path fill="none" d="M28 15v31M12 18q6 0 11 3m-11 4q6 0 11 3m-11 4q6 0 9 2m13-6q4-3 10-3m-10 9q4-3 10-3" />
          <path fill="#ed905c" d="M36 11q4-2 8-2v12l-4-2-4 4Z" />
        </g>
      ) : (
        <g>
          <path fill="#a5dcc1" d="M28 4c5 0 6 5 11 5s8 3 8 8c0 4 5 6 5 11s-5 6-5 11-3 8-8 8c-4 0-6 5-11 5s-7-5-11-5c-5 0-8-3-8-8s-5-6-5-11 5-7 5-11c0-5 3-8 8-8s6-5 11-5Z" />
          <circle cx="28" cy="28" r="16" fill="#f7fff7" />
          <path fill="none" d="m20 28 6 6 11-12" strokeWidth="3.5" stroke="#168465" />
        </g>
      )}
    </svg>
  )
}
