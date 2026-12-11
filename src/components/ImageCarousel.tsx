import { Carousel, CarouselContent, CarouselItem, type CarouselApi } from '@/components/ui/carousel'
import { cn } from '@/lib/utils'
import { ImageOff } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

interface ProductImage {
	url: string
	dimensions?: string
	order?: number
}

interface ImageCarouselProps {
	images: ProductImage[]
	title: string
	className?: string
	/** Called with the shown image's index, including 0 on first render. */
	onImageChange?: (index: number) => void
	onImageClick?: (index: number) => void
}

/** Product gallery: one large swipeable image with a thumbnail strip under it. */
export function ImageCarousel({ images, title, className, onImageChange, onImageClick }: ImageCarouselProps) {
	const [api, setApi] = useState<CarouselApi>()
	const [shown, setShown] = useState(0)
	const thumbs = useRef<(HTMLButtonElement | null)[]>([])
	const stripRef = useRef<HTMLDivElement>(null)

	// Keep `shown` in step with swipes; the strip follows along.
	useEffect(() => {
		if (!api) return
		const onSelect = () => setShown(api.selectedScrollSnap())
		api.on('select', onSelect)
		return () => {
			api.off('select', onSelect)
		}
	}, [api])

	useEffect(() => {
		if (images.length === 0) return
		onImageChange?.(shown)
		// Scroll only the strip (never the page) so the active thumbnail is visible.
		const strip = stripRef.current
		const thumb = thumbs.current[shown]
		if (strip && thumb) strip.scrollTo({ left: thumb.offsetLeft - strip.clientWidth / 2 + thumb.clientWidth / 2, behavior: 'smooth' })
	}, [shown, images, onImageChange])

	if (images.length === 0) {
		return (
			<div className={cn('flex h-full w-full items-center justify-center bg-zinc-900', className)}>
				<ImageOff className="h-12 w-12 text-zinc-500" />
			</div>
		)
	}

	return (
		<div className="flex h-full flex-col gap-4">
			<Carousel setApi={setApi} className="aspect-square w-full">
				<CarouselContent>
					{images.map((image, i) => (
						<CarouselItem key={image.url + i} className="relative flex aspect-square items-center justify-center bg-black">
							<button
								type="button"
								onClick={() => onImageClick?.(i)}
								aria-label={`View ${title} - Image ${i + 1} in full size`}
								className="flex h-full w-full items-center justify-center"
							>
								<img src={image.url} alt={`${title} - Image ${i + 1}`} className="max-h-full max-w-full object-contain" />
							</button>
						</CarouselItem>
					))}
				</CarouselContent>
			</Carousel>

			{images.length > 1 && (
				<div ref={stripRef} className="relative flex gap-3 overflow-x-auto p-1">
					{images.map((image, i) => (
						<button
							key={image.url + i}
							ref={(el) => {
								thumbs.current[i] = el
							}}
							type="button"
							aria-current={i === shown}
							onClick={() => api?.scrollTo(i)}
							className={cn(
								'relative aspect-square w-1/4 shrink-0 overflow-hidden border border-gray-800 bg-black sm:w-1/5 md:w-1/6',
								i === shown ? 'ring-2 ring-secondary' : 'hover:ring-1 hover:ring-primary/50',
							)}
						>
							<img src={image.url} alt={`${title} thumbnail ${i + 1}`} className="h-full w-full object-cover" />
						</button>
					))}
				</div>
			)}
		</div>
	)
}
