import { cn } from '@/lib/utils'
import { Link } from '@tanstack/react-router'
import { useEffect, useRef, useState, type ReactNode, type TouchEvent } from 'react'

export const MARKET_BANNER = '/images/market-background.jpg'

/** White "back" link that sits over a banner. */
export const BACK_LINK = 'relative z-50 inline-flex cursor-pointer items-center gap-1 bg-transparent py-2 text-sm uppercase text-white'

/** Banner heights. Each one tucks under the fixed site header. */
const HEIGHTS = {
	tall: '-mt-[8.5rem] pt-32 min-h-[calc(400px+8rem)] lg:-mt-24 lg:pt-24 lg:min-h-[calc(400px+6rem)]',
	slides: '-mt-[8.5rem] pt-32 h-[calc(320px+8rem)] lg:-mt-24 lg:pt-24 lg:h-[calc(400px+6rem)]',
	small: '-mt-[8.5rem] pt-32 min-h-[calc(200px+8rem)] lg:-mt-24 lg:pt-24 lg:min-h-[calc(200px+6rem)]',
	fit: '-mt-[8.5rem] pt-[8.5rem] lg:-mt-24 lg:pt-24',
} as const

/** How dark the vignette is. `strong` keeps white text readable over busy product photos. */
const SHADES = {
	soft: { base: 'bg-gray-700', vignette: 'opacity-40', dots: 'opacity-20' },
	strong: { base: 'bg-black', vignette: '', dots: 'opacity-30' },
} as const

type BannerHeroProps = {
	image?: string
	height?: keyof typeof HEIGHTS
	children: ReactNode
	onSwipe?: (direction: 1 | -1) => void
	testId?: string
	shade?: keyof typeof SHADES
	/** Replaces the default centred column, for pages that lay out their own content. */
	contentClassName?: string
}

/** Full-width photo banner with a dark vignette and dot texture over it. */
export function BannerHero({ image, height = 'tall', children, onSwipe, testId, shade = 'soft', contentClassName }: BannerHeroProps) {
	const tone = SHADES[shade]
	const startX = useRef<number | null>(null)

	const onTouchStart = (e: TouchEvent) => {
		startX.current = e.touches[0].clientX
	}
	const onTouchEnd = (e: TouchEvent) => {
		if (startX.current === null || !onSwipe) return
		const moved = startX.current - e.changedTouches[0].clientX
		startX.current = null
		if (Math.abs(moved) > 50) onSwipe(moved > 0 ? 1 : -1)
	}

	return (
		<section
			data-testid={testId}
			className={cn('relative overflow-hidden bg-cover bg-center bg-no-repeat', tone.base, HEIGHTS[height])}
			style={image ? { backgroundImage: `url("${image}")` } : undefined}
			onTouchStart={onSwipe ? onTouchStart : undefined}
			onTouchEnd={onSwipe ? onTouchEnd : undefined}
		>
			<div aria-hidden className="pointer-events-none absolute inset-0">
				<div
					className={cn('absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(0,0,0,0.6)_0%,rgba(0,0,0,0.9)_100%)]', tone.vignette)}
				/>
				<div
					className={cn(
						'absolute inset-0 bg-[radial-gradient(circle,rgba(255,255,255,0.3)_1px,transparent_1px)] bg-[length:10px_10px]',
						tone.dots,
					)}
				/>
			</div>
			<div
				className={
					contentClassName ??
					'relative z-10 mx-auto flex h-full max-w-7xl flex-col items-center justify-center p-8 text-center text-white lg:p-16'
				}
			>
				{children}
			</div>
		</section>
	)
}

/** Steps through `count` slides every `intervalMs`, and lets the caller jump or swipe. */
export function useSlides(count: number, intervalMs = 8000) {
	const [index, setIndex] = useState(0)

	useEffect(() => {
		if (count <= 1) return
		const timer = setInterval(() => setIndex((i) => (i + 1) % count), intervalMs)
		return () => clearInterval(timer)
	}, [count, intervalMs, index])

	const current = count > 0 ? Math.min(index, count - 1) : 0
	const step = (direction: 1 | -1) => setIndex(Math.max(0, Math.min(count - 1, current + direction)))

	return { index: current, setIndex, step }
}

export function SlideDots({ count, index, onPick }: { count: number; index: number; onPick: (i: number) => void }) {
	if (count <= 1) return null
	return (
		<div className="flex justify-center gap-2">
			{Array.from({ length: count }, (_, i) => (
				<button
					key={i}
					type="button"
					onClick={() => onPick(i)}
					aria-label={i === 0 ? 'Show intro slide' : `Show item ${i}`}
					aria-current={i === index}
					className={cn(
						'size-3 rounded-full transition-all duration-300',
						i === index ? 'scale-125 bg-white' : 'bg-white/40 hover:bg-white/60',
					)}
				/>
			))}
		</div>
	)
}

/** Heading used on banner slides. */
export function BannerTitle({ children, small }: { children: ReactNode; small?: boolean }) {
	return (
		<div className={cn('flex items-center justify-center', small ? 'h-16 lg:h-20' : 'h-24 lg:h-32')}>
			<h1 className={cn('font-heading', small ? 'text-2xl lg:text-4xl' : 'text-4xl lg:text-5xl')}>{children}</h1>
		</div>
	)
}

/** Square thumbnail linking to the item shown on the current slide. */
export function SlideThumbnail({ src, alt, href }: { src?: string; alt: string; href: string }) {
	return (
		<div className="mb-2 size-40 lg:size-48">
			{src && (
				<Link
					to={href}
					className="block size-full overflow-hidden rounded-lg shadow-xl ring-2 ring-white/20 transition-all hover:ring-secondary"
				>
					<img src={src} alt={alt} className="size-full object-cover transition-transform duration-300 hover:scale-105" />
				</Link>
			)}
		</div>
	)
}
