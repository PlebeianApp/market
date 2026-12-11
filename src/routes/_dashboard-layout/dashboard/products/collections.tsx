import { CatalogToolbar, ListNotice } from '@/components/dashboard/CatalogToolbar'
import { sortCatalog, type CatalogSort } from '@/components/dashboard/CatalogSortSelect'
import { DashboardListItem } from '@/components/layout/DashboardListItem'
import { Button } from '@/components/ui/button'
import { authStore } from '@/lib/stores/auth'
import { collectionFormActions } from '@/lib/stores/collection'
import { useDeleteCollectionMutation } from '@/publish/collections'
import {
	getCollectionId,
	getCollectionImages,
	getCollectionSummary,
	getCollectionTitle,
	useCollectionsByPubkey,
} from '@/queries/collections'
import { useDashboardTitle } from '@/routes/_dashboard-layout'
import { useAutoAnimate } from '@formkit/auto-animate/react'
import type { NDKEvent } from '@nostr-dev-kit/ndk'
import { createFileRoute, Outlet, useMatchRoute, useNavigate } from '@tanstack/react-router'
import { useStore } from '@tanstack/react-store'
import { StoreIcon, Trash } from 'lucide-react'
import { useMemo, useState, type MouseEvent } from 'react'

const SORTS = ['newest', 'oldest', 'recently-updated', 'least-updated'] as const

export const Route = createFileRoute('/_dashboard-layout/dashboard/products/collections')({
	component: CollectionsComponent,
})

/** Stops a row action from also toggling the row open. */
const only = (fn: () => void) => (e: MouseEvent) => {
	e.stopPropagation()
	fn()
}

function CollectionDetails({ collection }: { collection: NDKEvent }) {
	const summary = getCollectionSummary(collection)
	const image = getCollectionImages(collection)[0]?.[1]
	const productCount = collection.tags.filter((t) => t[0] === 'a').length
	const rows: [string, string | undefined][] = [
		['Summary', summary],
		['Description', collection.content],
	]

	return (
		<div className="space-y-3 border-t bg-gray-50 p-4 text-sm">
			{image && <img src={image} alt="Collection header" className="h-32 w-full rounded-md bg-gray-200 object-cover" />}
			{rows.map(
				([label, value]) =>
					value && (
						<div key={label}>
							<p className="mb-1 text-gray-600">{label}:</p>
							<p>{value}</p>
						</div>
					),
			)}
			<p className="text-gray-600">
				Products: <span className="font-medium">{productCount}</span>
			</p>
		</div>
	)
}

function CollectionsComponent() {
	useDashboardTitle('Collections')
	const { user, isAuthenticated } = useStore(authStore)
	const navigate = useNavigate()
	const matchRoute = useMatchRoute()
	const [openId, setOpenId] = useState<string | null>(null)
	const [sort, setSort] = useState<CatalogSort>('newest')
	const [listRef] = useAutoAnimate<HTMLUListElement>()

	const { data: collections = [], isLoading, error } = useCollectionsByPubkey(user?.pubkey || '')
	const sorted = useMemo(() => sortCatalog(collections, sort, getCollectionTitle), [collections, sort])
	const remove = useDeleteCollectionMutation()

	const onChildRoute =
		matchRoute({ to: '/dashboard/products/collections/$collectionId', fuzzy: true }) ||
		matchRoute({ to: '/dashboard/products/collections/new', fuzzy: true })

	if (!isAuthenticated || !user) return <ListNotice>Please log in to manage your collections.</ListNotice>
	if (onChildRoute) return <Outlet />

	const create = () => {
		collectionFormActions.reset()
		navigate({ to: '/dashboard/products/collections/new' })
	}

	const confirmDelete = (collection: NDKEvent) => {
		const id = getCollectionId(collection)
		if (id && confirm(`Are you sure you want to delete "${getCollectionTitle(collection)}"?`)) remove.mutate(id)
	}

	return (
		<div>
			<CatalogToolbar
				title="Collections"
				sort={sort}
				onSort={setSort}
				sortOptions={SORTS}
				createLabel="Create A Collection"
				createIcon="i-market"
				onCreate={create}
				testId="add-collection-button"
			/>
			<div className="p-4 lg:p-6">
				{isLoading ? (
					<ListNotice>Loading your collections...</ListNotice>
				) : error ? (
					<ListNotice tone="error">Failed to load collections: {error.message}</ListNotice>
				) : sorted.length === 0 ? (
					<div className="py-10 text-center text-sm text-gray-500">
						<span className="i-market h-5 w-5" />
						<h3 className="mt-2 text-lg font-semibold text-gray-700">No collections yet</h3>
						<p className="mt-1">
							Collections are optional. Use them as "Categories," "Favorites," or "Coming Soon," or leave them empty. Your shop, your way.
						</p>
						<p className="mt-1">Click the "Create A Collection" button to create your first one.</p>
					</div>
				) : (
					<ul ref={listRef} className="mt-4 flex flex-col gap-4">
						{sorted.map((collection) => {
							const id = getCollectionId(collection)
							const title = getCollectionTitle(collection)
							const deleting = remove.isPending && remove.variables === id
							return (
								<li key={collection.id} data-testid={`collection-item-${id}`}>
									<DashboardListItem
										isOpen={openId === id}
										onOpenChange={() => setOpenId(openId === id ? null : id)}
										triggerContent={<p className="font-semibold">{title}</p>}
										isDeleting={deleting}
										icon={<StoreIcon className="h-5 w-5 text-black" />}
										actions={
											<>
												<Button
													variant="ghost"
													size="sm"
													aria-label={`Edit ${title}`}
													onClick={only(() =>
														navigate({ to: '/dashboard/products/collections/$collectionId', params: { collectionId: id } }),
													)}
												>
													<span className="i-edit h-5 w-5" />
												</Button>
												<Button
													variant="ghost"
													size="sm"
													aria-label={`Delete ${title}`}
													disabled={deleting}
													onClick={only(() => confirmDelete(collection))}
												>
													{deleting ? (
														<span className="h-4 w-4 animate-spin rounded-full border-2 border-destructive border-t-transparent" />
													) : (
														<Trash className="h-4 w-4 text-destructive" />
													)}
												</Button>
											</>
										}
									>
										<CollectionDetails collection={collection} />
									</DashboardListItem>
								</li>
							)
						})}
					</ul>
				)}
			</div>
		</div>
	)
}
