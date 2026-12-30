import { Header } from "@/components/header"
import { Footer } from "@/components/footer"
import Link from "next/link"
import Image from "next/image"
import { Ruler, Truck, Wrench } from "lucide-react"

export const metadata = {
  title: "採寸費・取付費について｜IRONWORKS ado アイアン手すり",
  description:
    "千葉県千葉市の工房から片道 120km 圏内であれば、工房スタッフによる採寸・取付作業を承ります。採寸費は18,000円から、取付費は1人工27,000円から（税込）。別途、諸経費がかかります。",
  alternates: { canonical: "/measurement" },
}

const PRICE_ITEMS = [
  {
    icon: Ruler,
    name: "採寸費",
    price: "¥18,000〜",
    unit: "1回・税込",
    desc: "寸法と取付位置の確認",
  },
  {
    icon: Wrench,
    name: "取付費",
    price: "¥27,000〜",
    unit: "1人工・税込",
    desc: "大きさで人工数が変わる",
  },
  {
    icon: Truck,
    name: "諸経費",
    price: "別途",
    unit: "距離や内容により変動",
    desc: "交通費・運搬費・養生費",
  },
]

export default function MeasurementPage() {
  return (
    <>
      <Header />
      <main className="pt-20 lg:pt-24 pb-20 bg-background">
        <div className="border-b border-border">
          <div className="max-w-[1200px] mx-auto px-4 lg:px-8 py-12 lg:py-16">
            <p className="text-[10px] tracking-[0.4em] uppercase text-gold mb-3">
              Measurement &amp; Installation
            </p>
            <h1 className="font-serif text-3xl lg:text-5xl text-foreground mb-4">
              採寸費・取付費について
            </h1>
            <p className="text-[14px] leading-[1.95] text-muted-foreground max-w-[640px]">
              通常は佐川急便にてお届けしておりますが、当工房（千葉県千葉市）から片道 120km
              圏内であれば、工房スタッフによる採寸および取付作業を承っています。採寸費と取付費は、工房からの距離では変わりません。距離によって変わるのは諸経費だけです。
            </p>
          </div>
        </div>

        <div className="max-w-[800px] mx-auto px-4 lg:px-8 py-16">
          <div className="space-y-14">
            {/* 対応エリア */}
            <section>
              <p className="text-[10px] tracking-[0.4em] uppercase text-gold mb-2">
                Area
              </p>
              <h2 className="font-serif text-xl lg:text-2xl text-foreground mb-6 pb-3 border-b border-border">
                採寸・取付にお伺いできるエリア
              </h2>
              <div className="relative w-full mb-7 overflow-hidden rounded-md bg-secondary aspect-[4/3]">
                <Image
                  src="/images/info/measurement-area-map.jpg"
                  alt="IRONWORKS ado 採寸・取付対応エリアマップ（千葉県千葉市から片道 120km 圏内）"
                  fill
                  sizes="(max-width: 800px) 100vw, 800px"
                  className="object-contain bg-white"
                />
              </div>
              <div className="space-y-5">
                <p className="text-[14px] leading-[2] text-foreground/80">
                  当工房は <strong className="text-foreground">千葉県千葉市</strong>{" "}
                  にあります。片道走行距離 120km 圏内であれば、工房スタッフによる出張採寸・
                  取付作業を承ります。
                </p>
                <p className="text-[14px] leading-[2] text-foreground/80">
                  エリア外への配送は、通常通り佐川急便にて承ります。お近くの施工業者さま
                  への取付指示書もご用意できますので、お気軽にご相談ください。
                </p>
              </div>
            </section>

            {/* 料金 */}
            <section>
              <p className="text-[10px] tracking-[0.4em] uppercase text-gold mb-2">
                Pricing
              </p>
              <h2 className="font-serif text-xl lg:text-2xl text-foreground mb-6 pb-3 border-b border-border">
                採寸・取付の料金
              </h2>

              <div className="grid gap-9 md:grid-cols-3 md:gap-10">
                {PRICE_ITEMS.map((item, i) => (
                  <div
                    key={item.name}
                    className="relative flex flex-col items-center rounded-md bg-[#f3f4f6] px-5 py-7 text-center"
                  >
                    {i > 0 && (
                      <span
                        aria-hidden="true"
                        className="absolute left-1/2 -top-[34px] -translate-x-1/2 text-[28px] leading-none text-gold md:left-[-34px] md:top-1/2 md:-translate-y-1/2 md:translate-x-0"
                      >
                        ＋
                      </span>
                    )}
                    <item.icon className="mb-3 h-9 w-9 text-gold" strokeWidth={1.4} aria-hidden="true" />
                    <h3 className="text-[16px] font-medium text-foreground">{item.name}</h3>
                    <p className="mt-2 whitespace-nowrap font-serif text-[28px] leading-tight text-foreground">
                      {item.price}
                    </p>
                    <p className="mt-1 text-[13px] text-foreground/70">{item.unit}</p>
                    <p className="mt-4 w-full border-t border-border pt-4 text-[14px] leading-[1.8] text-foreground/80">
                      {item.desc}
                    </p>
                  </div>
                ))}
              </div>

              <div className="mt-8 space-y-5">
                <p className="text-[15px] leading-[2] text-foreground/80">
                  <strong className="text-foreground">採寸費・取付費とは別に、諸経費がかかります。</strong>
                  金額は現場までの距離や運ぶものの大きさによって変わるため、お見積もりで内訳をご案内します。
                </p>
                <p className="text-[15px] leading-[2] text-foreground/80">
                  <strong className="text-foreground">1人工（いちにんく）</strong>
                  とは、職人1人が1日作業する分の費用です。手すり 9 段以上とフェンスがセットになる場合、手すり 11 段以上など 1 つの大きさが大きい場合、作業が難しい場所の場合などは、必要な人工数が増えます。
                </p>
              </div>
            </section>

            {/* 注意事項 */}
            <section>
              <p className="text-[10px] tracking-[0.4em] uppercase text-gold mb-2">
                Notes
              </p>
              <h2 className="font-serif text-xl lg:text-2xl text-foreground mb-6 pb-3 border-b border-border">
                ご注意ください
              </h2>
              <ul className="space-y-4 text-[14px] leading-[2] text-foreground/80 list-disc pl-5">
                <li>
                  首都高・アクアラインを使用する場合の通行料は、諸経費に加算されます。
                </li>
                <li>
                  採寸費・取付費は最低料金です。大きさや現場の状況をもとに、諸経費を含めた金額をお見積もりでご提示します。
                </li>
                <li>
                  120km 圏外でも、ご相談のうえ対応できる場合があります。お気軽に
                  お問い合わせください。
                </li>
              </ul>
            </section>

            {/* 関連リンク */}
            <section>
              <p className="text-[10px] tracking-[0.4em] uppercase text-gold mb-2">
                Related
              </p>
              <h2 className="font-serif text-xl lg:text-2xl text-foreground mb-6 pb-3 border-b border-border">
                ご注文関連のご案内
              </h2>
              <ul className="space-y-3 text-[14px] text-foreground/80">
                <li>
                  <Link href="/shipping" className="text-gold hover:underline">
                    送料・配送について
                  </Link>
                </li>
                <li>
                  <Link href="/faq" className="text-gold hover:underline">
                    よくあるご質問（FAQ）
                  </Link>
                </li>
                <li>
                  <Link href="/trade" className="text-gold hover:underline">
                    工務店・設計事務所の方へ
                  </Link>
                </li>
                <li>
                  <Link href="/contact" className="text-gold hover:underline">
                    お問い合わせフォーム
                  </Link>
                </li>
              </ul>
            </section>
          </div>

          <div className="mt-12 text-center">
            <Link
              href="/contact"
              className="inline-block px-8 py-4 border border-gold text-gold text-[10px] tracking-[0.3em] uppercase hover:bg-gold hover:text-dark transition-colors"
            >
              採寸・取付のご相談をする
            </Link>
          </div>
        </div>
      </main>
      <Footer />
    </>
  )
}
