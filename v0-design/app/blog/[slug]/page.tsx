import type { Metadata } from "next"
import Link from "next/link"
import Image from "next/image"
import { notFound } from "next/navigation"
import { ArrowUpRight, Instagram, Play } from "lucide-react"
import { Header } from "@/components/header"
import { Footer } from "@/components/footer"
import { PrimaryCTA } from "@/components/ui/primary-cta"
import {
  BLOG_MENU_LABEL,
  BLOG_TITLE_TAG,
  BLOG_POSTS,
  BLOG_TITLE_FONT,
  INSTAGRAM_ACCOUNT_URL,
  INSTAGRAM_HANDLE,
  getBlogPost,
  getSortedBlogPosts,
  type BlogPhoto,
} from "@/lib/blog-data"

const SITE_URL = "https://ado.tantetuzest.com"

export function generateStaticParams() {
  return BLOG_POSTS.map((p) => ({ slug: p.slug }))
}

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const p = getBlogPost(slug)
  if (!p) return {}
  const title = `${p.title}｜${BLOG_TITLE_TAG}｜IRONWORKS ado`
  return {
    title,
    description: p.description,
    alternates: { canonical: `/blog/${p.slug}` },
    openGraph: {
      type: "article",
      url: `${SITE_URL}/blog/${p.slug}`,
      siteName: "IRONWORKS ado",
      title,
      description: p.description,
      locale: "ja_JP",
      images: [{ url: `${SITE_URL}${p.hero.src}` }],
    },
    // ダミー期間は検索エンジンに載せない
    ...(p.dummy ? { robots: { index: false, follow: false } } : {}),
  }
}

/** 写真の縦横比。リール動画の縦長（9:16）もそのまま見せる。極端な横長だけ 3:2 に収める */
function photoRatio(photo: BlogPhoto): number {
  return Math.min(Math.max(photo.w / photo.h, 9 / 16), 1.5)
}

/**
 * 本文（写真・文章・見出し）は同じ幅の 1 本の列にそろえる。
 * 縦長のリール写真（9:16）が主役なので、パソコンでも細めの列にして、写真と文章の左右端を合わせる。
 */
const COLUMN_WIDTH = "max-w-[480px]"

/** 1 行分の文章を「、」「。」の位置で区切る。「先日、」のような短いまとまりは、次のまとまりとつなぐ */
const SHORT_CLAUSE = 6
function splitClauses(line: string): string[] {
  const raw = line.match(/[^、。]+[、。]?/g) ?? [line]
  const out: string[] = []
  for (const c of raw) {
    const prev = out[out.length - 1]
    if (prev !== undefined && prev.replace(/[、。]$/, "").length <= SHORT_CLAUSE && prev.endsWith("、")) {
      out[out.length - 1] = prev + c
    } else {
      out.push(c)
    }
  }
  return out
}

/**
 * 文章を「、」「。」で区切り、ひとまとまりを 1 行に置く（途中で不自然に折り返さない）。
 * 長いまとまりは、文節の切れ目（word-break: auto-phrase）で折り返す。
 * 空行（\n\n）は段落の区切り、改行（\n）はそのまま改行。
 */
function BlogText({ body }: { body: string }) {
  const paragraphs = body.split(/\n{2,}/)
  return (
    <div className="space-y-7">
      {paragraphs.map((para, i) => (
        <p
          key={i}
          className="text-[15px] md:text-[16px] leading-[2.2] text-foreground/90 [word-break:auto-phrase] [line-break:strict] [text-wrap:pretty]"
        >
          {para.split("\n").flatMap((line, li) =>
            splitClauses(line).map((clause, ci) => (
              <span key={`${li}-${ci}`} className="block">
                {clause}
              </span>
            )),
          )}
        </p>
      ))}
    </div>
  )
}

/**
 * 箱組みの本文（長めの読み物用）。InDesign の「均等配置（最終行左揃え）」と同じ組み方。
 * 文節ではなく文字単位で折り返し（禁則処理あり）、行末は文字の間を均等に広げて右端をそろえる。
 * 文節で折り返すと行末が大きく余って字間が開くため、文字単位にして字間のばらつきを抑える。
 * 折り返しは文節の切れ目（word-break: auto-phrase）。段落は空行で区切る。
 */
function BlogProse({ body }: { body: string }) {
  return (
    <div className="space-y-6">
      {body.split(/\n{2,}/).map((para, i) => (
        <p
          key={i}
          className="text-[15px] md:text-[16px] leading-[2.1] text-foreground/90 text-justify [text-justify:inter-character] [text-spacing-trim:space-first] [line-break:strict] [overflow-wrap:anywhere]"
        >
          {para}
        </p>
      ))}
    </div>
  )
}

export default async function BlogPostPage({ params }: Props) {
  const { slug } = await params
  const post = getBlogPost(slug)
  if (!post) notFound()

  const sorted = getSortedBlogPosts()
  const idx = sorted.findIndex((p) => p.slug === post.slug)
  const newer = idx > 0 ? sorted[idx - 1] : undefined
  const older = idx < sorted.length - 1 ? sorted[idx + 1] : undefined

  const articleJsonLd = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    description: post.description,
    datePublished: post.date,
    author: { "@type": "Organization", name: "IRONWORKS ado" },
    publisher: { "@type": "Organization", name: "IRONWORKS ado" },
    mainEntityOfPage: `${SITE_URL}/blog/${post.slug}`,
    image: `${SITE_URL}${post.hero.src}`,
  }

  return (
    <>
      {!post.dummy && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(articleJsonLd) }} />
      )}
      <Header />
      <main className="pt-20 lg:pt-24 pb-20 bg-background">
        {post.dummy && (
          <div className="bg-dark text-white text-center text-[12px] tracking-wider py-2 px-4">
            ※ レイアウト確認用のダミーです（写真・文章は仮のものです）
          </div>
        )}

        <article className={`${COLUMN_WIDTH} mx-auto px-4 sm:px-0`}>
          {/* パンくず */}
          <nav className="pt-8 text-[11px] tracking-[0.12em] text-muted-foreground uppercase">
            <Link href="/" className="hover:text-gold transition-colors">Home</Link>
            <span className="mx-2">/</span>
            <Link href="/blog" className="hover:text-gold transition-colors">{BLOG_MENU_LABEL}</Link>
          </nav>

          {/* タイトル */}
          <header className="mt-6 mb-8">
            <div className="flex items-center gap-3">
              <span className="rounded-full bg-gold/10 text-gold text-[11px] tracking-wide px-3 py-1">{post.category}</span>
              <p className="text-[11px] tracking-[0.15em] text-muted-foreground">{post.date.replaceAll("-", ".")}</p>
            </div>
            <h1
              className="mt-3 text-[22px] md:text-[26px] font-normal leading-[1.7] tracking-[0.04em] text-foreground [word-break:auto-phrase]"
              style={{ fontFamily: BLOG_TITLE_FONT }}
            >
              {(post.titleLines ?? [post.title]).map((line) => (
                <span key={line} className="block">
                  {line}
                </span>
              ))}
            </h1>
          </header>

          {/* 写真と文章を交互に並べる（Instagram と同じ流れ） */}
          <div className="space-y-8">
            {post.blocks.map((b, i) =>
              b.type === "photo" ? (
                <figure key={i}>
                  <div
                    className="relative w-full overflow-hidden rounded-lg bg-secondary"
                    style={{ aspectRatio: photoRatio(b) }}
                  >
                    <Image
                      src={b.src}
                      alt={b.alt}
                      fill
                      priority={i <= 1}
                      sizes="(max-width: 480px) 100vw, 480px"
                      className="object-cover"
                    />
                    {post.dummy && (
                      <span className="absolute right-2 top-2 rounded bg-dark/70 text-white text-[10px] px-2 py-0.5">
                        ダミー写真
                      </span>
                    )}
                  </div>
                  {b.caption && <figcaption className="mt-2 text-[12px] text-muted-foreground">{b.caption}</figcaption>}
                </figure>
              ) : b.type === "prose" ? (
                <BlogProse key={i} body={b.body} />
              ) : b.type === "link" ? (
                <Link
                  key={i}
                  href={b.href}
                  className="-mt-3 inline-flex items-center gap-1.5 text-[14px] text-gold underline underline-offset-4 hover:opacity-70 transition-opacity"
                >
                  {b.label}
                  <ArrowUpRight className="w-4 h-4" />
                </Link>
              ) : b.type === "heading" ? (
                <h2
                  key={i}
                  className="pt-4 text-[18px] md:text-[20px] font-medium leading-[1.7] tracking-[0.04em] text-foreground"
                  style={{ fontFamily: BLOG_TITLE_FONT }}
                >
                  {b.body}
                </h2>
              ) : (
                <BlogText key={i} body={b.body} />
              ),
            )}
          </div>

          {/* Instagram のリールへの案内（制作風景など） */}
          {post.reel && (
            <a
              href={post.reel.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group mt-10 flex items-center gap-4 rounded-lg border border-gold/30 bg-muted/60 px-5 py-4 hover:border-gold transition-colors"
            >
              <span className="shrink-0 inline-flex h-10 w-10 items-center justify-center rounded-full bg-gold text-white">
                <Play className="w-4 h-4 ml-0.5" fill="currentColor" />
              </span>
              <span className="flex-1">
                <span className="block text-[10px] tracking-[0.3em] uppercase text-gold">Reel</span>
                <span className="block mt-0.5 text-[14px] md:text-[15px] leading-[1.8] text-foreground [word-break:auto-phrase]">
                  {post.reel.text}
                </span>
              </span>
              <Instagram className="shrink-0 w-5 h-5 text-foreground/60 group-hover:text-gold transition-colors" />
            </a>
          )}

          {/* ハッシュタグ */}
          <ul className="mt-10 flex flex-wrap gap-x-3 gap-y-1">
            {post.hashtags.map((t) => (
              <li key={t} className="text-[13px] text-gold">#{t}</li>
            ))}
          </ul>

          {/* Instagram */}
          <a
            href={post.instagramUrl ?? INSTAGRAM_ACCOUNT_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-6 inline-flex items-center gap-1.5 text-[13px] text-foreground hover:text-gold transition-colors"
          >
            Instagram {INSTAGRAM_HANDLE} でも見る
            <ArrowUpRight className="w-4 h-4" />
          </a>

          {/* 相談 CTA */}
          <div className="mt-12 rounded-lg border border-gold/30 bg-muted/60 p-6 md:p-8 text-center">
            <p className="font-serif text-[18px] md:text-xl text-foreground mb-2">階段・玄関の手すりのご相談</p>
            <p className="text-[13px] md:text-sm text-muted-foreground mb-5 leading-relaxed">
              「まだ迷っている」という段階でも大丈夫です。お気軽にお問い合わせください。
            </p>
            <div className="flex justify-center">
              <PrimaryCTA href="/contact" variant="gold" size="md" withArrow>
                ご相談はこちら
              </PrimaryCTA>
            </div>
          </div>

          {/* 関連リンク */}
          {post.related && post.related.length > 0 && (
            <ul className="mt-8 space-y-2">
              {post.related.map((r) => (
                <li key={r.href}>
                  <Link href={r.href} className="text-[14px] text-gold underline underline-offset-4 hover:opacity-70 transition-opacity">
                    {r.label}
                  </Link>
                </li>
              ))}
            </ul>
          )}

          {/* 前後の記事 */}
          <nav className="mt-12 grid grid-cols-2 gap-4 border-t border-border pt-6 text-[13px]">
            <div>
              {older && (
                <Link href={`/blog/${older.slug}`} className="block hover:text-gold transition-colors">
                  <span className="block text-[11px] text-muted-foreground mb-1">← 前の記事</span>
                  <span className="leading-snug line-clamp-2" style={{ fontFamily: BLOG_TITLE_FONT }}>{older.title}</span>
                </Link>
              )}
            </div>
            <div className="text-right">
              {newer && (
                <Link href={`/blog/${newer.slug}`} className="block hover:text-gold transition-colors">
                  <span className="block text-[11px] text-muted-foreground mb-1">次の記事 →</span>
                  <span className="leading-snug line-clamp-2" style={{ fontFamily: BLOG_TITLE_FONT }}>{newer.title}</span>
                </Link>
              )}
            </div>
          </nav>

          <div className="mt-10 text-center">
            <Link href="/blog" className="text-[13px] text-muted-foreground hover:text-gold transition-colors">
              ブログ一覧へ戻る
            </Link>
          </div>
        </article>
      </main>
      <Footer />
    </>
  )
}
