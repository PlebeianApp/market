import CartItem from '@/components/CartItem'
import { Separator } from '@/components/ui/separator'
import { cartActions, cartStore } from '@/lib/stores/cart'
import { cn } from '@/lib/utils'
import { useAutoAnimate } from '@formkit/auto-animate/react'
import { useStore } from '@tanstack/react-store'
import { ChevronDown } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { UserCard } from './UserCard'

interface CartSummaryProps {
	className?: string
	allowQuantityChanges?: boolean
	allowShippingChanges?: boolean
	showExpandedDetails?: boolean
}

type SellerTotals = (typeof cartStore.state.sellerData)[string]

const EMPTY_SELLER: SellerTotals = {
	satsTotal: 0,
	currencyTotals: {},
	shares: { sellerAmount: 0, communityAmount: 0, sellerPercentage: 90 },
	shippingSats: 0,
}

const sat = (n: number) => `${Math.round(n).toLocaleString()} sat`
const pct = (n: number) => `${n.toFixed(2)}%`

/** One label/value line of a summary. */
function Line({ label, value, className }: { label: ReactNode; value: ReactNode; className?: string }) {
	return (
		<div className={cn('flex justify-between text-sm', className)}>
			<dt>{label}</dt>
			<dd>{value}</dd>
		</div>
	)
}

/**
 * The checkout side panel before payment: one card per seller with their
 * items, totals and how the payment splits between merchant and community,
 * then the cart-wide totals.
 */
export function CartSummary({
	className,
	allowQuantityChanges = true,
	allowShippingChanges = true,
	showExpandedDetails = false,
}: CartSummaryProps) {
	const { cart, sellerData, productsBySeller, totalInSats, totalShippingInSats, totalByCurrency, shippingByCurrency } = useStore(cartStore)
	const [listRef, setAnimated] = useAutoAnimate()
	const [open, setOpen] = useState(showExpandedDetails)

	const lines = Object.values(cart.products)
	const unshipped = lines.filter((line) => !line.shippingMethodId).length
	const subtotal = totalInSats - totalShippingInSats

	useEffect(() => {
		if (lines.length === 0) return
		cartActions.groupProductsBySeller()
		cartActions.updateSellerData()
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [cart.products])

	useEffect(() => setAnimated(true), [listRef, setAnimated])

	const editing = allowQuantityChanges
	const setAmount = (id: string, amount: number) => editing && cartActions.handleProductUpdate('setAmount', id, amount)
	const remove = (id: string) => editing && cartActions.handleProductUpdate('remove', id)

	return (
		<div className={className}>
			{unshipped > 0 && (
				<p role="alert" className="mb-4 border-l-4 border-yellow-400 bg-yellow-50 px-7 py-4 text-sm text-yellow-700">
					{`Please select shipping for ${unshipped} ${unshipped === 1 ? 'item' : 'items'} before checkout.`}
				</p>
			)}

			<div ref={listRef} className="space-y-6">
				{Object.entries(productsBySeller).map(([seller, items]) => {
					const totals = sellerData[seller] ?? EMPTY_SELLER
					const { sellerAmount, communityAmount, sellerPercentage } = totals.shares
					return (
						<section key={seller} className="rounded-lg border bg-white p-4 shadow-md">
							<header className="mb-4">
								<UserCard pubkey={seller} size="sm" subtitle="nip-05" />
							</header>
							<ul className="space-y-6">
								{items.map((item, i) => (
									<li key={item.id} className={cn('rounded-lg p-3', i % 2 ? 'bg-white' : 'bg-gray-100')}>
										<CartItem
											productId={item.id}
											sellerPubkey={item.sellerPubkey}
											amount={item.amount}
											onQuantityChange={setAmount}
											onRemove={remove}
											hideShipping={!allowShippingChanges}
											isEditable={editing}
										/>
									</li>
								))}
							</ul>
							<dl className="mt-4 space-y-1">
								{Object.entries(totals.currencyTotals).map(([cur, amount]) => (
									<Line key={cur} label={`Products (${cur}):`} value={`${amount.toFixed(2)} ${cur}`} />
								))}
								<Line label="Shipping:" value={<b className="font-semibold">{sat(totals.shippingSats)}</b>} />
								<Line label="Total:" value={sat(totals.satsTotal)} className="font-semibold" />
							</dl>
							<h4 className="mt-3 text-sm font-semibold">Payment Breakdown</h4>
							<div className="mt-1 h-2 overflow-hidden rounded-full bg-gray-800">
								<div className="h-full bg-blue-500" style={{ width: `${sellerPercentage}%` }} />
							</div>
							<dl className="mt-1">
								<Line label="Merchant:" value={`${sat(sellerAmount)} (${pct(sellerPercentage)})`} />
								{communityAmount > 0 && (
									<Line label="Community Share:" value={`${sat(communityAmount)} (${pct(100 - sellerPercentage)})`} />
								)}
							</dl>
						</section>
					)
				})}
			</div>

			<div className="mt-4 space-y-3 pt-4">
				<dl className="mb-2 space-y-1">
					<Line label="Subtotal:" value={sat(subtotal)} />
					<Line label="Shipping:" value={sat(totalShippingInSats)} />
					<Line label="Total:" value={sat(totalInSats)} className="text-lg font-bold" />
				</dl>
				<button
					type="button"
					aria-expanded={open}
					onClick={() => setOpen((v) => !v)}
					className="flex w-full items-center justify-between rounded-lg border bg-gray-50 p-2 text-sm"
				>
					View Details
					<ChevronDown className={cn('size-4 transition-transform', open && 'rotate-180')} />
				</button>
				{open && (
					<dl className="space-y-2 rounded-lg bg-gray-50 p-2">
						{Object.entries(totalByCurrency).map(([cur, amount]) => (
							<Line key={`p-${cur}`} label={`Products (${cur}):`} value={amount.toFixed(2)} />
						))}
						{Object.entries(shippingByCurrency).map(([cur, amount]) => (
							<Line key={`s-${cur}`} label={`Shipping (${cur}):`} value={amount.toFixed(2)} />
						))}
						<Separator className="my-2" />
						<Line label="Subtotal:" value={sat(subtotal)} />
						<Line label="Shipping:" value={sat(totalShippingInSats)} />
						<Separator className="my-2" />
						<Line label="Grand Total:" value={sat(totalInSats)} className="font-semibold" />
					</dl>
				)}
			</div>
		</div>
	)
}
