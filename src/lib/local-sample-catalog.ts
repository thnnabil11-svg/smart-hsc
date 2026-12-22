import type { Textbook } from '@/app/(frontend)/study'

// Sample catalog seed for the local database (approved 2026-12-16).
// Every book/chapter here is clearly marked নমুনা (sample). These are NOT
// official textbook names, NOT a verified board syllabus, and carry no
// PDF material links. Sample chapters stay `draft` (public catalog shows
// its "not published yet" notice instead of any fake reading material.
// Covers are typographic and generated from book data (theme: 'auto', colour only, no patterns),
// so no cover image is ever needed. Real books are added through the
// admin panel into the database;
// this seed only runs when the books table is empty.
const chapter = (book: number, n: number) => ({
  id: `sample-book-${book}-chapter-${n}`,
  chapterName: `নমুনা অধ্যায় ${['১', '২', '৩', '৪'][n - 1]}`,
  title: 'নমুনা পাঠ — আসল অধ্যায় নয়',
  isFree: false,
  status: 'draft' as const,
  materialUrl: null,
})

export const localSampleCatalog: Textbook[] = [
  {
    id: 'sample-book-1',
    title: 'নমুনা বই ১',
    subject: 'নমুনা বিষয়',
    category: 'আবশ্যিক',
    theme: 'auto',
    sample: true,
    batches: ['2027', '2028'],
    chapters: [chapter(1, 1), chapter(1, 2), chapter(1, 3), chapter(1, 4)],
  },
  {
    id: 'sample-book-2',
    title: 'নমুনা বই ২',
    subject: 'নমুনা বিষয়',
    category: 'আবশ্যিক',
    theme: 'auto',
    sample: true,
    batches: ['2027', '2028'],
    chapters: [chapter(2, 1), chapter(2, 2), chapter(2, 3)],
  },
  {
    id: 'sample-book-3',
    title: 'নমুনা বই ৩',
    subject: 'নমুনা বিষয়',
    category: 'মানবিক',
    theme: 'auto',
    sample: true,
    batches: ['2027', '2028'],
    chapters: [chapter(3, 1), chapter(3, 2), chapter(3, 3), chapter(3, 4)],
  },
  {
    id: 'sample-book-4',
    title: 'নমুনা বই ৪',
    subject: 'নমুনা বিষয়',
    category: 'মানবিক',
    theme: 'auto',
    sample: true,
    batches: ['2027', '2028'],
    chapters: [chapter(4, 1), chapter(4, 2), chapter(4, 3)],
  },
  {
    id: 'sample-book-5',
    title: 'নমুনা বই ৫',
    subject: 'নমুনা বিষয়',
    category: 'মানবিক',
    theme: 'auto',
    sample: true,
    batches: ['2027'],
    chapters: [chapter(5, 1), chapter(5, 2), chapter(5, 3)],
  },
  {
    id: 'sample-book-6',
    title: 'নমুনা বই ৬',
    subject: 'নমুনা বিষয়',
    category: 'অন্যান্য',
    theme: 'auto',
    sample: true,
    batches: ['2028'],
    chapters: [chapter(6, 1), chapter(6, 2), chapter(6, 3)],
  },
]

export const localDemoNotice =
  'নমুনা বই দেখানো হচ্ছে — আসল বই যোগ হলে এখানে দেখতে পাবে।'
