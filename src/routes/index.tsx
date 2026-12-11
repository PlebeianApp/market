import { CategoryBar } from '@/components/CategoryBar'
import { FeaturedSections } from '@/components/FeaturedSections'
import { BannerHero, BannerTitle, MARKET_BANNER } from '@/components/hero/BannerHero'
import { InfiniteProductList } from '@/components/InfiniteProductList'
import { Button } from '@/components/ui/button'
import { PRODUCT_CATEGORIES } from '@/lib/constants'
import { authStore } from '@/lib/stores/auth'
import { productFormActions } from '@/lib/stores/product'
import { uiActions } from '@/lib/stores/ui'
import { getProductCategories, productsQueryOptions } from '@/queries/products'
import type { NDKEvent } from '@nostr-dev-kit/ndk'
import { useQuery } from '@tanstack/react-query'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useStore } from '@tanstack/react-store'
import { useMemo } from 'react'
import { z } from 'zod'

export const Route = createFileRoute('/')({
	component: HomePage,
	validateSearch: z.object({ tag: z.string().optional() }),
})

/** Standard categories that at least one loaded product uses. */
function useCategoriesInUse(): string[] {
	const { data = [] } = useQuery({
		...productsQueryOptions(500),
		// The relay pool may not be ready on first load; ask again until something arrives.
		refetchInterval: (query) => (query.state.data?.length ? false : 3000),
	})
	return useMemo(() => {
		const used = new Set((data as NDKEvent[]).flatMap((event) => getProductCategories(event).map(([, name]) => name)))
		return PRODUCT_CATEGORIES.filter((name) => used.has(name))
	}, [data])
}

function HomePage() {
	const navigate = useNavigate()
	const { tag } = Route.useSearch()
	const { isAuthenticated } = useStore(authStore)
	const categories = useCategoriesInUse()

	const startSelling = () => (isAuthenticated ? productFormActions.openCreateProductDrawer() : uiActions.openDialog('login'))

	// Categories are browsed on the products page.
	const pickCategory = (category: string | undefined) =>
		category ? navigate({ to: '/products', search: { tag: category } }) : navigate({ to: '/' })

	return (
		<div>
			<BannerHero image={MARKET_BANNER}>
				<div className="mt-16 lg:mt-0">
					<BannerTitle>Buy & Sell Stuff with sats</BannerTitle>
					<Button variant="secondary" size="lg" onClick={startSelling} className="rounded bg-focus hover:bg-focus-foreground-hover">
						<span className="i-nostr size-6" />
						Start Selling
					</Button>
				</div>
			</BannerHero>

			{categories.length > 0 && <CategoryBar categories={categories} onPick={pickCategory} />}

			<FeaturedSections maxItemsPerSection={5} />

			<div className="px-8 py-4">
				<InfiniteProductList title="All Products" scrollKey="homepage-products" chunkSize={20} threshold={1000} autoLoad tag={tag} />
			</div>
		</div>
	)
}
