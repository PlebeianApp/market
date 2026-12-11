import { useAuth } from '@/lib/stores/auth'
import { cartActions, useCart } from '@/lib/stores/cart'
import { uiActions } from '@/lib/stores/ui'
import { cn } from '@/lib/utils'
import { getItemTestLabelCoordinate } from '@/lib/utils/testLabelFilters'
import {
	getProductImages,
	getProductPrice,
	getProductStock,
	getProductTitle,
	getProductVisibility,
	isNSFWProduct,
	productQueryOptions,
} from '@/queries/products'
import { NDKEvent } from '@nostr-dev-kit/ndk'
import { useQueryClient } from '@tanstack/react-query'
import { Link, useLocation } from '@tanstack/react-router'
import { Check } from 'lucide-react'
import { useState, type MouseEvent, type ReactNode } from 'react'
import { PriceDisplay } from './PriceDisplay'
import { ZapButton } from './social/ZapButton'
import { TestListingNotice } from './TestListingNotice'
import { Button } from './ui/button'

export interface ProductCardProps extends React.HTMLAttributes<HTMLDivElement> {
	product: NDKEvent
}

const CART_BUTTON = 'h-10 rounded-lg bg-black px-4 font-medium text-white transition-all disabled:cursor-not-allowed disabled:bg-gray-400'
const PILL = 'rounded-full px-4 py-1 text-xs font-medium'
const ADDED_FOR_MS = 1200

/** Reads the listing's tags into the few facts the card shows. */
function readListing(product: NDKEvent) {
	const stockTag = getProductStock(product)
	const stock = stockTag ? parseInt(stockTag[1]) : undefined
	const visibility = getProductVisibility(product)?.[1] || 'on-sale'
	const price = getProductPrice(product)
	return {
		title: getProductTitle(product),
		image: getProductImages(product)?.[0]?.[1],
		price: price ? { value: parseFloat(price[1]), currency: price[2] || 'SATS' } : undefined,
		stock,
		visibility,
		// Pre-orders can always be added; everything else needs a positive stock tag.
		soldOut: visibility !== 'pre-order' && (stock === undefined || stock === 0),
		nsfw: isNSFWProduct(product),
		testCoordinate: getItemTestLabelCoordinate(product),
	}
}

/** Grid card for one listing: picture, title, price, stock and an add-to-cart control. */
export function ProductCard({ product, className }: ProductCardProps) {
	const listing = readListing(product)
	const { stock, visibility, soldOut } = listing
	const { user, isAuthenticated } = useAuth()
	const { cart } = useCart()
	const queryClient = useQueryClient()
	const { pathname } = useLocation()
	const [adding, setAdding] = useState(false)
	const [justAdded, setJustAdded] = useState(false)

	const mine = isAuthenticated && user?.pubkey === product.author.pubkey
	const inCart = cart.products[product.id]?.amount ?? 0
	const atLimit = stock !== undefined && inCart >= stock
	const unavailable = visibility === 'hidden'

	// The card is a link, so its buttons must not also navigate.
	const addToCart = async (e: MouseEvent) => {
		e.preventDefault()
		e.stopPropagation()
		if (mine || unavailable || soldOut || atLimit) return
		setAdding(true)
		try {
			await cartActions.addProduct(product)
			setJustAdded(true)
			setTimeout(() => setJustAdded(false), ADDED_FOR_MS)
		} finally {
			setAdding(false)
		}
	}

	const added: ReactNode = (
		<>
			<Check className="mr-2 h-4 w-4" /> Added
		</>
	)

	let cartControl: ReactNode
	if (mine) {
		cartControl = (
			<Button className={cn(CART_BUTTON, 'w-full')} disabled>
				Your Product
			</Button>
		)
	} else if (inCart > 0) {
		cartControl = (
			<div className="flex gap-2">
				<span className="flex h-10 items-center rounded-lg border-2 border-pink-300 bg-pink-100 px-2 text-sm font-medium text-pink-800">
					{inCart}
				</span>
				<Button className={cn(CART_BUTTON, 'flex-1')} onClick={addToCart} disabled={adding || unavailable || atLimit}>
					{adding ? 'Adding...' : justAdded ? added : atLimit ? 'Max' : 'Add'}
				</Button>
			</div>
		)
	} else {
		const label = unavailable
			? 'Not Available'
			: soldOut
				? 'Out of Stock'
				: justAdded
					? added
					: adding
						? 'Adding...'
						: visibility === 'pre-order'
							? 'Pre-order'
							: 'Add to Cart'
		cartControl = (
			<Button
				className={cn(CART_BUTTON, 'w-full', adding && 'scale-95 opacity-75')}
				onClick={addToCart}
				disabled={adding || unavailable || soldOut}
			>
				{label}
			</Button>
		)
	}

	return (
		<Link
			to={`/products/${product.id}`}
			data-testid="product-card"
			onClick={() => {
				// Prime the product page's cache and remember where the shopper came from.
				queryClient.setQueryData(productQueryOptions(product.id).queryKey, product)
				uiActions.setProductSourcePath(pathname)
			}}
			className={cn(
				'group flex w-full flex-col overflow-hidden rounded-lg border border-zinc-800 bg-white shadow-sm transition-shadow hover:shadow-md',
				className,
			)}
		>
			<div className="relative aspect-square overflow-hidden border-b border-zinc-800">
				{listing.image ? (
					<img
						src={listing.image}
						alt={listing.title}
						loading="lazy"
						className="h-full w-full object-cover transition-transform group-hover:scale-105"
					/>
				) : (
					<div className="flex h-full w-full items-center justify-center bg-gray-100 text-gray-400">No image</div>
				)}
				{listing.nsfw && (
					<span className="absolute top-2 left-2 rounded bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold text-white">NSFW</span>
				)}
				{/* ADR-0009 test-listing marker; icon only because the whole card navigates. */}
				{listing.testCoordinate && (
					<TestListingNotice coordinate={listing.testCoordinate} variant="icon" className="absolute top-2 right-2" />
				)}
			</div>

			<div className="flex flex-1 flex-col gap-2 p-2">
				<h2 className="truncate border-b border-gray-200 pb-2 text-sm font-medium">{listing.title}</h2>

				<div className="flex items-center justify-between">
					{listing.price && <PriceDisplay priceValue={listing.price.value} originalCurrency={listing.price.currency} />}
					{visibility === 'pre-order' ? (
						<span className={cn(PILL, 'bg-blue-100 text-blue-800')}>Pre-order</span>
					) : soldOut ? (
						<span className={cn(PILL, 'bg-red-100 text-red-800')}>Out of stock</span>
					) : stock !== undefined ? (
						<span className={cn(PILL, 'bg-gray-200')}>{stock} in stock</span>
					) : null}
				</div>

				<div className="mt-auto flex gap-2">
					<div className="flex-1">{cartControl}</div>
					<ZapButton event={product} />
				</div>
			</div>
		</Link>
	)
}
