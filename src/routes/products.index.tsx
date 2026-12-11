import { CategoryBar } from '@/components/CategoryBar'
import { BannerHero, BannerTitle, MARKET_BANNER, SlideDots, SlideThumbnail, useSlides } from '@/components/hero/BannerHero'
import { InfiniteProductList } from '@/components/InfiniteProductList'
import { ProductFilters, defaultProductFilters, type ProductFilterState } from '@/components/ProductFilters'
import { ShowTestListingsToggle } from '@/components/ShowTestListingsToggle'
import { Button } from '@/components/ui/button'
import { PRODUCT_CATEGORIES } from '@/lib/constants'
import { authStore } from '@/lib/stores/auth'
import { productFormActions } from '@/lib/stores/product'
import { uiActions } from '@/lib/stores/ui'
import { useConfigQuery } from '@/queries/config'
import { useFeaturedProducts } from '@/queries/featured'
import { getProductImages, getProductTitle, productByATagQueryOptions, productsQueryOptions } from '@/queries/products'
import type { NDKEvent } from '@nostr-dev-kit/ndk'
import { useQueries, useQuery } from '@tanstack/react-query'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useStore } from '@tanstack/react-store'
import { useState } from 'react'
import { z } from 'zod'

export const Route = createFileRoute('/products/')({
	component: ProductsPage,
	validateSearch: z.object({ tag: z.string().optional() }),
})

const hasImage = (event: NDKEvent) => event.tags.some(([name, value]) => name === 'image' && !!value)

/** Products the app operator has featured, in their chosen order, once each has loaded. */
function useFeaturedEvents(addresses: string[] = []): NDKEvent[] {
	const results = useQueries({
		queries: addresses.map((address) => {
			const [, pubkey, dTag] = address.split(':')
			return { ...productByATagQueryOptions(pubkey, dTag), enabled: !!pubkey && !!dTag }
		}),
	})
	return results.flatMap(({ data }) => (data && hasImage(data) ? [data] : []))
}

/** Slides after the intro: featured products, or the newest four with photos if none are featured. */
function useSlideProducts(): NDKEvent[] {
	const { data: config, isLoading: configLoading } = useConfigQuery()
	const { data: featured, isLoading: featuredLoading } = useFeaturedProducts(config?.appPublicKey || '')
	const featuredEvents = useFeaturedEvents(featured?.featuredProducts)
	const { data: recent = [] } = useQuery({
		...productsQueryOptions(500),
		// The relay pool may not be ready on first load; ask again until something arrives.
		refetchInterval: (query) => (query.state.data?.length ? false : 3000),
	})

	if (featuredEvents.length > 0) return featuredEvents
	// Wait for the featured list before falling back, so generic products don't flash first.
	if (configLoading || featuredLoading) return []
	return (recent as NDKEvent[]).filter(hasImage).slice(0, 4)
}

function ProductsPage() {
	const navigate = useNavigate()
	const { tag } = Route.useSearch()
	const { isAuthenticated } = useStore(authStore)
	const [filters, setFilters] = useState<ProductFilterState>(defaultProductFilters)

	const slideProducts = useSlideProducts()
	const slides = useSlides(slideProducts.length + 1)
	const product = slides.index > 0 ? slideProducts[slides.index - 1] : undefined
	const photo = product ? getProductImages(product)[0]?.[1] : undefined
	const title = product ? getProductTitle(product) : ''

	const startSelling = () => (isAuthenticated ? productFormActions.openCreateProductDrawer() : uiActions.openDialog('login'))

	const pickCategory = (category: string | undefined) =>
		navigate({ to: '/products', search: category ? (prev: Record<string, unknown>) => ({ ...prev, tag: category }) : undefined })

	return (
		<div>
			<BannerHero image={product ? photo : MARKET_BANNER} height="slides" onSwipe={slides.step}>
				{product ? (
					<>
						<SlideThumbnail src={photo} alt={title || 'Featured product'} href={`/products/${product.id}`} />
						<BannerTitle small>{title || 'Loading...'}</BannerTitle>
					</>
				) : (
					<>
						<BannerTitle>Browse Products</BannerTitle>
						<Button variant="secondary" size="lg" onClick={startSelling} className="mb-6 rounded bg-focus hover:bg-focus-foreground-hover">
							<span className="i-nostr size-6" />
							Start Selling
						</Button>
					</>
				)}
				<SlideDots count={slideProducts.length + 1} index={slides.index} onPick={slides.setIndex} />
			</BannerHero>

			<CategoryBar
				categories={PRODUCT_CATEGORIES}
				active={tag}
				onPick={pickCategory}
				actions={
					<>
						<ShowTestListingsToggle />
						<ProductFilters filters={filters} onFiltersChange={setFilters} />
					</>
				}
			/>

			<div className="px-8 py-4">
				<InfiniteProductList
					title="All Products"
					scrollKey="products-page"
					chunkSize={20}
					threshold={1000}
					autoLoad
					tag={tag}
					showOutOfStock={filters.showOutOfStock}
					hidePreorder={filters.hidePreorder}
					sort={filters.sort}
					country={filters.country}
				/>
			</div>
		</div>
	)
}
