import Link from "next/link"
import Image from "next/image"
import { ArrowRight } from "lucide-react"
import { BLOG_NAME, BLOG_TAGLINE, BLOG_TITLE_FONT, getSortedBlogPosts } from "@/lib/blog-data"

/**
 * トップページに出す「ブログ」の最新記事（3 件）。
 * 記事データは lib/blog-data.ts が正本。ダミー記事（dummy: true）は本番では出さない想定。
 */
export function BlogLatest() {
  const posts = getSortedBlogPosts().slice(0, 3)

  return (
    <div className="mb-16">
      <div className="flex items-end justify-between gap-4 mb-6">
        <div>
          <span className="inline-block text-xs tracking-[0.3em] text-gold uppercase">Blog</span>
          <h3
            className="mt-2 text-2xl md:text-3xl font-normal tracking-[0.06em] text-dark"
            style={{ fontFamily: BLOG_TITLE_FONT }}
          >
            {BLOG_NAME}
          </h3>
          <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
            {BLOG_TAGLINE}
          </p>
        </div>
        <Link
          href="/blog"
          className="shrink-0 inline-flex items-center gap-1.5 text-sm text-gold hover:gap-2.5 transition-all duration-300"
        >
          一覧を見る
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>

      {/* スマホは 2 件、広い画面は 3 件 */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3 md:gap-6 [&>*:nth-child(3)]:hidden md:[&>*:nth-child(3)]:block">
        {posts.map((p) => (
          <Link key={p.slug} href={`/blog/${p.slug}`} className="group block">
            <div className="relative aspect-square overflow-hidden rounded-lg bg-secondary">
              <Image
                src={p.hero.src}
                alt={p.hero.alt}
                fill
                sizes="(max-width: 768px) 50vw, 380px"
                className="object-cover transition-transform duration-500 group-hover:scale-105"
              />
              <span className="absolute left-2 top-2 rounded-full bg-white/90 text-[10px] tracking-wide text-foreground px-2.5 py-1">
                {p.category}
              </span>
            </div>
            <p className="mt-3 text-[11px] tracking-[0.15em] text-muted-foreground">{p.date.replaceAll("-", ".")}</p>
            <h4
              className="mt-1 text-[14px] md:text-[16px] font-normal leading-[1.7] text-dark group-hover:text-gold transition-colors line-clamp-3"
              style={{ fontFamily: BLOG_TITLE_FONT }}
            >
              {(p.titleLines ?? [p.title]).map((line) => (
                <span key={line} className="block">
                  {line}
                </span>
              ))}
            </h4>
          </Link>
        ))}
      </div>
    </div>
  )
}
