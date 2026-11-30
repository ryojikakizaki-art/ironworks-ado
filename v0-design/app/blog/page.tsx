import type { Metadata } from "next"
import Link from "next/link"
import Image from "next/image"
import { ArrowUpRight } from "lucide-react"
import { Header } from "@/components/header"
import { Footer } from "@/components/footer"
import {
  BLOG_CATEGORIES,
  BLOG_DESCRIPTION,
  BLOG_LEAD,
  BLOG_NAME,
  BLOG_TAGLINE,
  BLOG_TITLE_TAG,
  BLOG_TITLE_FONT,
  INSTAGRAM_ACCOUNT_URL,
  INSTAGRAM_HANDLE,
  getSortedBlogPosts,
} from "@/lib/blog-data"

const SITE_URL = "https://ado.tantetuzest.com"

export const metadata: Metadata = {
  title: `${BLOG_TITLE_TAG}｜施工事例とお客様の声を写真で｜IRONWORKS ado`,
  description: BLOG_DESCRIPTION,
  alternates: { canonical: "/blog" },
  openGraph: {
    type: "website",
    url: `${SITE_URL}/blog`,
    siteName: "IRONWORKS ado",
    title: `${BLOG_TITLE_TAG}｜IRONWORKS ado`,
    description: BLOG_DESCRIPTION,
    locale: "ja_JP",
  },
}

export default function BlogIndexPage() {
  const posts = getSortedBlogPosts()
  const hasDummy = posts.some((p) => p.dummy)

  return (
    <>
      <Header />
      <main className="pt-20 lg:pt-24 pb-20 bg-background">
        {hasDummy && (
          <div className="bg-dark text-white text-center text-[12px] tracking-wider py-2 px-4">
            ※ レイアウト確認用のダミーです（写真・文章は仮のものです）
          </div>
        )}

        <div className="border-b border-border">
          <div className="max-w-[1100px] mx-auto px-4 lg:px-8 py-12 lg:py-16">
            <p className="text-[10px] tracking-[0.4em] uppercase text-gold mb-3">Blog</p>
            <h1 className="text-3xl lg:text-5xl font-normal tracking-[0.06em] text-foreground" style={{ fontFamily: BLOG_TITLE_FONT }}>
              {BLOG_NAME}
            </h1>
            <p
              className="mt-4 text-[17px] md:text-[20px] font-medium leading-[1.7] tracking-[0.04em] text-foreground/65"
              style={{ fontFamily: BLOG_TITLE_FONT }}
            >
              「{BLOG_TAGLINE}」
            </p>
            <p className="mt-4 text-[13px] md:text-sm text-muted-foreground leading-[2]">
              {BLOG_LEAD.map((line) => (
                <span key={line} className="block">
                  {line}
                </span>
              ))}
            </p>
            <a
              href={INSTAGRAM_ACCOUNT_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-6 inline-flex items-center gap-1.5 text-[13px] text-gold hover:opacity-70 transition-opacity"
            >
              Instagram {INSTAGRAM_HANDLE} では、動画もご覧いただけます
              <ArrowUpRight className="w-4 h-4" />
            </a>
          </div>
        </div>

        <div className="max-w-[1100px] mx-auto px-4 lg:px-8 mt-8">
          {/* カテゴリ（見出しの目印。記事のあるカテゴリだけを出す。絞り込みは記事が増えてから追加） */}
          <ul className="flex flex-wrap gap-2 mb-8" aria-label="カテゴリ">
            <li className="rounded-full bg-dark text-white text-[12px] px-4 py-1.5">すべて</li>
            {BLOG_CATEGORIES.filter((c) => posts.some((p) => p.category === c)).map((c) => (
              <li key={c} className="rounded-full border border-border bg-white text-[12px] text-muted-foreground px-4 py-1.5">
                {c}
              </li>
            ))}
          </ul>

          <div className="grid grid-cols-2 md:grid-cols-3 gap-x-3 gap-y-8 md:gap-x-5 md:gap-y-10">
            {posts.map((p) => (
              <Link key={p.slug} href={`/blog/${p.slug}`} className="group block">
                <div className="relative aspect-square overflow-hidden rounded-lg bg-secondary">
                  <Image
                    src={p.hero.src}
                    alt={p.hero.alt}
                    fill
                    sizes="(max-width: 768px) 50vw, 340px"
                    className="object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <span className="absolute left-2 top-2 rounded-full bg-white/90 text-[10px] tracking-wide text-foreground px-2.5 py-1">
                    {p.category}
                  </span>
                </div>
                <div className="pt-3">
                  <p className="text-[11px] tracking-[0.15em] text-muted-foreground">{p.date.replaceAll("-", ".")}</p>
                  <h2
                    className="mt-1 text-[15px] md:text-[17px] font-normal leading-[1.7] text-foreground group-hover:text-gold transition-colors line-clamp-3"
                    style={{ fontFamily: BLOG_TITLE_FONT }}
                  >
                    {(p.titleLines ?? [p.title]).map((line) => (
                      <span key={line} className="block">
                        {line}
                      </span>
                    ))}
                  </h2>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </main>
      <Footer />
    </>
  )
}
