// Brand wordmark + dial. Ink on light, paper on dark. Min width 110px (brand rule).
export default function Logo({ height = 40 }: { height?: number }) {
  const width = Math.round((height * 906) / 198.03)
  return (
    <picture>
      <source srcSet="/logo/svg/mawasem-logo-horizontal-paper.svg" media="(prefers-color-scheme: dark)" />
      <img className="logo" src="/logo/svg/mawasem-logo-horizontal-ink.svg" alt="مواسم" width={width} height={height} />
    </picture>
  )
}
