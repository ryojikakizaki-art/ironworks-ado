"use client"

import { BLOG_MENU_LABEL } from "@/lib/blog-data"
import { motion, useInView } from "framer-motion"
import { useRef } from "react"
import Link from "next/link"
import Image from "next/image"
import { Instagram, Mail } from "lucide-react"
import { LineIcon } from "@/components/ui/line-icon"

const footerLinks = {
  products: {
    title: "製品",
    links: [
      // いずれも /#lineup を指すリンク切れだったため実在の行き先へ。
      // 横型/縦型は /products の ?cat= で絞り込める（カテゴリと1対1で対応）。
      // 「ロートアイアン」は横型・縦型にまたがる様式名でカテゴリと1対1にならないため、
      // ロートアイアン商品を集めた /categories/antique へ。
      // 「階段・フェンス」は stair と fence の2カテゴリにまたがるため絞り込まず全件へ。
      { label: "横型手すり", href: "/products?cat=handrail_h" },
      { label: "縦型手すり", href: "/products?cat=handrail_v" },
      { label: "ロートアイアン", href: "/categories/antique" },
      { label: "階段・フェンス", href: "/products" },
    ],
  },
  support: {
    title: "ご利用案内",
    links: [
      { label: "ご注文について", href: "/about" },
      { label: "価格一覧", href: "/price" },
      { label: "よくあるご質問", href: "/faq" },
      { label: "送料・配送について", href: "/shipping" },
      { label: "採寸費・取付費について", href: "/measurement" },
      { label: "読みもの", href: "/column" },
      { label: BLOG_MENU_LABEL, href: "/blog" },
      { label: "お問い合わせ", href: "/contact" },
      { label: "業者様へ", href: "/trade" },
      { label: "塗装について", href: "/paint" },
      { label: "溶融亜鉛メッキ", href: "/galvanizing" },
    ],
  },
  company: {
    title: "IRONWORKS ado",
    links: [
      { label: "ご挨拶", href: "/greeting" },
      { label: "特定商取引法に基づく表記", href: "/tokushoho" },
    ],
  },
}

const socialLinks = [
  { icon: LineIcon, href: "https://lin.ee/Tnjukrf", label: "LINE" },
  { icon: Instagram, href: "https://www.instagram.com/ironworks_ado/", label: "Instagram" },
  { icon: Mail, href: "mailto:ado@tantetuzest.com", label: "メール" },
]

export function Footer() {
  const ref = useRef(null)
  const isInView = useInView(ref, { once: true, margin: "-100px" })

  return (
    <footer ref={ref} className="bg-dark text-white">
      <div className="max-w-7xl mx-auto px-6 py-16 md:py-20">
        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-12 lg:gap-8">
          {/* Brand Column */}
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={isInView ? { opacity: 1, y: 0 } : {}}
            transition={{ duration: 0.6 }}
            className="lg:col-span-1"
          >
            <Link
              href="/"
              aria-label="IRONWORKS ado トップへ"
              className="inline-block mb-6 group"
            >
              <div className="relative w-12 h-14 transition-opacity duration-300 group-hover:opacity-70">
                <Image
                  src="/images/ado_logo_W.png"
                  alt="IRONWORKS ado"
                  fill
                  sizes="48px"
                  className="object-contain object-left"
                />
              </div>
            </Link>
            <p className="text-white/60 text-sm leading-relaxed mb-6">
              鍛冶職人の工房から、直接。
              <br />
              一点ずつ心を込めて、お届けします。
            </p>

            {/* Social Links */}
            <div className="flex gap-3">
              {socialLinks.map((social) => {
                const Icon = social.icon
                return (
                  <a
                    key={social.label}
                    href={social.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-10 h-10 rounded-full border border-white/20 flex items-center justify-center hover:bg-gold hover:border-gold transition-all duration-300 hover:scale-110"
                    aria-label={social.label}
                  >
                    <Icon className="w-4 h-4" />
                  </a>
                )
              })}
            </div>
          </motion.div>

          {/* Link Columns */}
          {Object.entries(footerLinks).map(([key, section], index) => (
            <motion.div
              key={key}
              initial={{ opacity: 0, y: 30 }}
              animate={isInView ? { opacity: 1, y: 0 } : {}}
              transition={{ duration: 0.6, delay: 0.1 * (index + 1) }}
            >
              <h4 className="font-serif text-sm mb-6 text-gold">{section.title}</h4>
              <ul className="space-y-3">
                {section.links.map((link) => (
                  <li key={link.label}>
                    <Link
                      href={link.href}
                      className="text-white/60 text-sm hover:text-white transition-colors duration-300 inline-block relative group"
                    >
                      {link.label}
                      <span className="absolute -bottom-0.5 left-0 w-0 h-px bg-gold group-hover:w-full transition-all duration-300" />
                    </Link>
                  </li>
                ))}
              </ul>
            </motion.div>
          ))}
        </div>

        {/* Bottom Bar */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={isInView ? { opacity: 1 } : {}}
          transition={{ duration: 0.6, delay: 0.4 }}
          className="mt-16 pt-8 border-t border-white/10 flex flex-col md:flex-row justify-between items-center gap-4"
        >
          <p className="text-white/40 text-xs">
            &copy; {new Date().getFullYear()} 鍛鉄工房ZEST / IRONWORKS ado（事業者：蠣﨑 良治）. All rights reserved.
          </p>
          <div className="flex gap-6">
            <Link href="/terms" className="text-white/40 text-xs hover:text-white transition-colors duration-300">
              利用規約
            </Link>
            <Link href="/privacy" className="text-white/40 text-xs hover:text-white transition-colors duration-300">
              プライバシーポリシー
            </Link>
          </div>
        </motion.div>
      </div>
    </footer>
  )
}
