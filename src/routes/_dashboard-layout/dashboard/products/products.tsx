import { CatalogToolbar, ListNotice } from '@/components/dashboard/CatalogToolbar'
import { sortCatalog, type CatalogSort } from '@/components/dashboard/CatalogSortSelect'
import { ShareProductDialog } from '@/components/dialogs/ShareProductDialog'
import { DashboardListItem } from '@/components/layout/DashboardListItem'
import { TooltipButton } from '@/components/shared/TooltipButton'
import { authStore } from '@/lib/stores/auth'
import { useDeleteProductMutation } from '@/publish/products'
import {
	getProductDescription,
	getProductId,
	getProductImages,
	getProductPrice,
	getProductStock,
	getProductTitle,
	getProductVisibility,
	productQueryOptions,
	productsByPubkeyQueryOptions,
} from '@/queries/products'
import { useDashboardTitle } from '@/routes/_dashboard-layout'
import { useAutoAnimate } from '@formkit/auto-animate/react'
import type { NDKEvent } from '@nostr-dev-kit/ndk'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createFileRoute, Link, Outlet, useMatchRoute, useNavigate } from '@tanstack/react-router'
import { useStore } from '@tanstack/react-store'
import { Clock, Eye, EyeOff, PackageIcon, Trash, type LucideIcon } from 'lucide-react'
import { useMemo, useState, type MouseEvent, type ReactNode } from 'react'

const SORTS = ['alphabetical', 'alphabetical-reverse', 'newest', 'oldest', 'recently-updated', 'least-updated'] as const

/** Icon and text colour for each listing visibility. */
const VISIBILITY: Record<string, { Icon: LucideIcon; tone: string }> = {
	hidden: { Icon: EyeOff, tone: 'text-gray-500' },
	'pre-order': { Icon: Clock, tone: 'text-blue-600' },
	'on-sale': { Icon: Eye, tone: 'text-green-600' },
}

const visibilityOf = (product: NDKEvent) => getProductVisibility(product)?.[1] || 'on-sale'

export const Route = createFileRoute('/_dashboard-layout/dashboard/products/products')({
	component: ProductsOverviewComponent,
})

/** Stops a row action from also toggling the row open. */
const only = (fn: () => void) => (e: MouseEvent) => {
	e.stopPropagation()
	fn()
}

function ProductRow({ product }: { product: NDKEvent }) {
	const image = getProductImages(product)[0]?.[1]
	const look = VISIBILITY[visibilityOf(product)]
	return (
		<div className="flex items-center gap-3">
			{image ? (
				<img src={image} alt="" className="h-10 w-10 shrink-0 rounded object-cover" />
			) : (
				<div className="flex h-10 w-10 shrink-0 items-center justify-center rounded bg-gray-100">
					<PackageIcon className="h-5 w-5 text-gray-400" />
				</div>
			)}
			<div className="flex min-w-0 items-center gap-2">
				{look && <look.Icon className={`h-4 w-4 ${look.tone}`} aria-hidden />}
				<p className="truncate font-semibold">{getProductTitle(product)}</p>
			</div>
		</div>
	)
}

function ProductDetails({ product }: { product: NDKEvent }) {
	const queryClient = useQueryClient()
	const image = getProductImages(product)[0]?.[1]
	const price = getProductPrice(product)
	const visibility = visibilityOf(product)
	const stock = getProductStock(product)?.[1]

	return (
		<Link
			to={`/products/${product.id}`}
			onClick={() => queryClient.setQueryData(productQueryOptions(product.id).queryKey, product)}
			className="block space-y-3 border-t bg-gray-50 p-4 text-sm transition-colors hover:bg-gray-100"
		>
			{image && <img src={image} alt="Product image" className="h-32 w-full rounded-md bg-gray-200 object-cover" />}
			<div>
				<p className="mb-1 text-gray-600">Description:</p>
				<p>{getProductDescription(product) || 'No description'}</p>
			</div>
			<div className="flex justify-between text-gray-600">
				<p>
					Price: <span className="font-medium">{price ? `${price[1]} ${price[2]}` : 'Price not set'}</span>
				</p>
				<p>
					Visibility: <span className={`font-medium capitalize ${VISIBILITY[visibility]?.tone ?? ''}`}>{visibility}</span>
				</p>
			</div>
			{stock && (
				<p className="text-gray-600">
					Stock: <span className="font-medium">{stock} in stock</span>
				</p>
			)}
			<p className="text-right text-xs text-gray-400">Click to view product page →</p>
		</Link>
	)
}

function RowAction({
	label,
	tooltip,
	onClick,
	disabled,
	children,
}: {
	label: string
	tooltip: string
	onClick: () => void
	disabled?: boolean
	children: ReactNode
}) {
	return (
		<TooltipButton variant="ghost" size="sm" tooltip={tooltip} aria-label={label} disabled={disabled} onClick={only(onClick)}>
			{children}
		</TooltipButton>
	)
}

function ProductsOverviewComponent() {
	useDashboardTitle('Products')
	const { user, isAuthenticated } = useStore(authStore)
	const navigate = useNavigate()
	const matchRoute = useMatchRoute()
	const [openId, setOpenId] = useState<string | null>(null)
	const [sort, setSort] = useState<CatalogSort>('newest')
	const [sharing, setSharing] = useState<NDKEvent | null>(null)
	const [listRef] = useAutoAnimate<HTMLUListElement>()

	// The owner's own list includes hidden products.
	const options = productsByPubkeyQueryOptions(user?.pubkey ?? '', true)
	const { data: products, isLoading, error } = useQuery({ ...options, enabled: options.enabled && isAuthenticated })
	const sorted = useMemo(() => sortCatalog(products ?? [], sort, getProductTitle), [products, sort])
	const remove = useDeleteProductMutation()

	const onChildRoute =
		matchRoute({ to: '/dashboard/products/products/$productId', fuzzy: true }) ||
		matchRoute({ to: '/dashboard/products/products/new', fuzzy: true })

	if (!isAuthenticated || !user) return <ListNotice>Please log in to manage your products.</ListNotice>
	if (onChildRoute) return <Outlet />

	const confirmDelete = (product: NDKEvent) => {
		const id = getProductId(product)
		if (id && confirm(`Are you sure you want to delete "${getProductTitle(product)}"?`)) remove.mutate(id)
	}

	return (
		<div>
			<CatalogToolbar
				title="Products"
				sort={sort}
				onSort={setSort}
				sortOptions={SORTS}
				createLabel="Add A Product"
				createIcon="i-product"
				onCreate={() => navigate({ to: '/dashboard/products/products/new' })}
				testId="add-product-button"
			/>
			<div className="p-4 lg:p-6">
				{isLoading ? (
					<ListNotice>Loading your products...</ListNotice>
				) : error ? (
					<ListNotice tone="error">Failed to load products: {error.message}</ListNotice>
				) : sorted.length === 0 ? (
					<div className="px-6 py-10 text-center text-gray-500">
						<span className="i-product h-5 w-5" />
						<h3 className="mt-2 text-lg font-semibold text-gray-700">No products yet</h3>
						<p className="mt-1 text-sm">Click the "Add A Product" button to create your first one.</p>
					</div>
				) : (
					<ul ref={listRef} className="mt-4 flex flex-col gap-4">
						{sorted.map((product) => {
							const title = getProductTitle(product)
							const deleting = remove.isPending && remove.variables === getProductId(product)
							return (
								<li key={product.id}>
									<DashboardListItem
										isOpen={openId === product.id}
										onOpenChange={() => setOpenId(openId === product.id ? null : product.id)}
										triggerContent={<ProductRow product={product} />}
										isDeleting={deleting}
										icon={false}
										actions={
											<>
												<RowAction
													tooltip="Edit"
													label={`Edit ${title}`}
													onClick={() => navigate({ to: '/dashboard/products/products/$productId', params: { productId: product.id } })}
												>
													<span className="i-edit h-5 w-5" />
												</RowAction>
												<RowAction tooltip="Share" label={`Share ${title}`} onClick={() => setSharing(product)}>
													<span className="i-sharing h-4 w-4" />
												</RowAction>
												<RowAction tooltip="Delete" label={`Delete ${title}`} disabled={deleting} onClick={() => confirmDelete(product)}>
													{deleting ? (
														<span className="h-4 w-4 animate-spin rounded-full border-2 border-destructive border-t-transparent" />
													) : (
														<Trash className="h-4 w-4 text-destructive" />
													)}
												</RowAction>
											</>
										}
									>
										<ProductDetails product={product} />
									</DashboardListItem>
								</li>
							)
						})}
					</ul>
				)}
			</div>

			{sharing && (
				<ShareProductDialog
					open
					onOpenChange={(open) => !open && setSharing(null)}
					productId={getProductId(sharing) || sharing.id}
					pubkey={sharing.pubkey}
					title={getProductTitle(sharing)}
				/>
			)}
		</div>
	)
}
