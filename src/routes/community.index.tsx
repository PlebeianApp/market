import { CollectionCard } from '@/components/CollectionCard'
import { FeaturedUserCard } from '@/components/FeaturedUserCard'
import { BannerHero, BannerTitle, MARKET_BANNER, SlideDots, useSlides } from '@/components/hero/BannerHero'
import { ItemGrid } from '@/components/ItemGrid'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { authStore } from '@/lib/stores/auth'
import { blacklistStore } from '@/lib/stores/blacklist'
import { uiActions } from '@/lib/stores/ui'
import { filterBlacklistedPubkeys } from '@/lib/utils/blacklistFilters'
import { collectionByATagQueryOptions, collectionsQueryOptions, getCollectionId, getCollectionTitle } from '@/queries/collections.tsx'
import { useConfigQuery } from '@/queries/config'
import { useFeaturedCollections } from '@/queries/featured'
import { useV4VMerchants } from '@/queries/v4v'
import type { NDKEvent } from '@nostr-dev-kit/ndk'
import { useQueries, useQuery } from '@tanstack/react-query'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useStore } from '@tanstack/react-store'

export const Route = createFileRoute('/community/')({
	component: CommunityRoute,
})

const firstImage = (event: NDKEvent) => event.tags.find(([name, value]) => name === 'image' && !!value)?.[1]

/** Collections for the banner: the featured ones, or the newest four with a cover if none are featured. */
function useSlideCollections(recent: NDKEvent[]): NDKEvent[] {
	const { data: config, isLoading: configLoading } = useConfigQuery()
	const { data: featured, isLoading: featuredLoading } = useFeaturedCollections(config?.appPublicKey || '')
	const results = useQueries({
		queries: (featured?.featuredCollections ?? []).map((address) => {
			const [, pubkey, dTag] = address.split(':')
			return { ...collectionByATagQueryOptions(pubkey, dTag), enabled: !!pubkey && !!dTag }
		}),
	})
	const featuredEvents = results.flatMap(({ data }) => (data && firstImage(data) ? [data] : []))

	if (featuredEvents.length > 0) return featuredEvents
	// Wait for the featured list before falling back, so generic collections don't flash first.
	if (configLoading || featuredLoading) return []
	return recent.filter(firstImage).slice(0, 4)
}

function CommunityRoute() {
	const collectionsQuery = useQuery(collectionsQueryOptions)
	const collections = collectionsQuery.data || []
	const isLoadingCollections = collectionsQuery.isLoading
	const collectionsError = collectionsQuery.error

	const merchantsQuery = useV4VMerchants()
	const isLoadingMerchants = merchantsQuery.isLoading
	const merchantsError = merchantsQuery.error
	// Re-render when the blacklist changes so blocked merchants drop out.
	useStore(blacklistStore)
	const filteredMerchantPubkeys = filterBlacklistedPubkeys(merchantsQuery.data || [])

	const { isAuthenticated } = useStore(authStore)
	const slideCollections = useSlideCollections(collections)
	const slides = useSlides(slideCollections.length + 1)
	const collection = slides.index > 0 ? slideCollections[slides.index - 1] : undefined

	const startSelling = () => (isAuthenticated ? uiActions.openDrawer('createCollection') : uiActions.openDialog('login'))

	return (
		<div data-testid="community-page">
			<BannerHero testId="community-hero" image={collection ? firstImage(collection) : MARKET_BANNER} onSwipe={slides.step}>
				<div className="mt-16 flex flex-col items-center gap-6 lg:mt-0">
					{collection ? (
						<>
							<BannerTitle>{getCollectionTitle(collection) || 'Loading...'}</BannerTitle>
							<Button variant="secondary" size="lg" asChild>
								<Link to={`/collection/${getCollectionId(collection)}`}>View Collection</Link>
							</Button>
						</>
					) : (
						<>
							<BannerTitle>Browse Collections</BannerTitle>
							<Button variant="secondary" size="lg" onClick={startSelling} className="rounded bg-focus hover:bg-focus-foreground-hover">
								<span className="i-nostr size-6" />
								Start Selling
							</Button>
						</>
					)}
					<SlideDots count={slideCollections.length + 1} index={slides.index} onPick={slides.setIndex} />
				</div>
			</BannerHero>

			<div className="flex flex-col gap-12 px-4 py-4">
				<section aria-label="Community collections" data-testid="community-collections-section">
					<ItemGrid title="Collections">
						{isLoadingCollections ? (
							<CollectionSkeletons count={12} />
						) : collectionsError ? (
							<CollectionsError error={collectionsError as Error} onRetry={() => collectionsQuery.refetch()} />
						) : collections.length === 0 ? (
							<div className="col-span-full py-8 text-gray-500 text-center" data-testid="community-collections-empty">
								No collections found
							</div>
						) : (
							collections.map((collection) => (
								<div key={collection.id} data-testid="community-collection-card">
									<CollectionCard collection={collection} />
								</div>
							))
						)}
					</ItemGrid>
				</section>
				<section aria-label="Community merchants" data-testid="community-merchants-section">
					<ItemGrid title="Merchants" cols={2} smCols={2} lgCols={2} xlCols={3} gap={16}>
						{isLoadingMerchants ? (
							<MerchantSkeletons count={6} />
						) : merchantsError ? (
							<MerchantsError error={merchantsError as Error} onRetry={() => merchantsQuery.refetch()} />
						) : filteredMerchantPubkeys.length === 0 ? (
							<div className="col-span-full py-8 text-gray-500 text-center" data-testid="community-merchants-empty">
								No merchants found
							</div>
						) : (
							filteredMerchantPubkeys.map((pubkey) => (
								<div key={pubkey} data-testid="community-merchant-card">
									<FeaturedUserCard userPubkey={pubkey} />
								</div>
							))
						)}
					</ItemGrid>
				</section>
			</div>
		</div>
	)
}

// Skeleton loading component for collections grid
function CollectionSkeletons({ count = 12 }: { count?: number }) {
	return (
		<>
			{Array.from({ length: count }).map((_, i) => (
				<div key={i} className="flex flex-col gap-3" data-testid="community-collections-skeleton">
					<Skeleton className="h-40 w-full rounded-lg" />
					<Skeleton className="h-4 w-full" />
					<Skeleton className="h-3 w-1/2" />
				</div>
			))}
		</>
	)
}

// Skeleton loading component for merchants grid
function MerchantSkeletons({ count = 6 }: { count?: number }) {
	return (
		<>
			{Array.from({ length: count }).map((_, i) => (
				<div key={i} className="flex flex-col gap-3" data-testid="community-merchants-skeleton">
					<Skeleton className="h-40 w-full rounded-lg" />
					<Skeleton className="h-4 w-full" />
					<Skeleton className="h-3 w-3/4" />
				</div>
			))}
		</>
	)
}

// Render error state for collections
function CollectionsError({ error, onRetry }: { error: Error | null; onRetry: () => void }) {
	if (!error) return null
	return (
		<div
			className="col-span-full flex flex-col justify-center items-center gap-4 px-4 py-12 text-center"
			data-testid="community-collections-error"
		>
			<h3 className="font-semibold text-lg">Unable to load collections</h3>
			<p className="max-w-md text-muted-foreground">
				{error instanceof Error ? error.message : 'There was a problem connecting to relays.'}
			</p>
			<Button variant="secondary" size="sm" onClick={onRetry} data-testid="community-collections-retry">
				Retry
			</Button>
		</div>
	)
}

// Render error state for merchants
function MerchantsError({ error, onRetry }: { error: Error | null; onRetry: () => void }) {
	if (!error) return null
	return (
		<div
			className="col-span-full flex flex-col justify-center items-center gap-4 px-4 py-12 text-center"
			data-testid="community-merchants-error"
		>
			<h3 className="font-semibold text-lg">Unable to load merchants</h3>
			<p className="max-w-md text-muted-foreground">
				{error instanceof Error ? error.message : 'There was a problem connecting to relays.'}
			</p>
			<Button variant="secondary" size="sm" onClick={onRetry} data-testid="community-merchants-retry">
				Retry
			</Button>
		</div>
	)
}
