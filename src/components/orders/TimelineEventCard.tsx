import type { ReactNode } from 'react'
import { CheckCircle, Copy } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { cn, copyToClipboard } from '@/lib/utils'
import type { NDKEvent } from '@nostr-dev-kit/ndk'

export interface TimelineEventCardProps {
	event: NDKEvent
	title: string
	icon: ReactNode
	type: string
	timelineIndex: number
}

const STATUS_LABEL: Record<string, string> = {
	confirmed: 'Order Confirmed',
	processing: 'Order Processing',
	shipped: 'Order Shipped',
}

/** Order lifecycle events get a shaded header; plain messages do not. */
const SHADED = new Set(['status', 'shipping', 'payment', 'payment_request'])

const BADGE = 'w-full justify-center sm:w-auto sm:justify-start'

function tagValue(tags: string[][], name: string, at = 1): string | undefined {
	return tags.find((tag) => tag[0] === name)?.[at]
}

/** The badge beside the title: the new status, or the sats requested or paid. */
function headerBadge(type: string, tags: string[][]): ReactNode {
	if (type === 'status' || type === 'shipping') {
		const status = tagValue(tags, 'status')
		if (!status) return null
		return (
			<Badge variant="outline" className={BADGE}>
				{STATUS_LABEL[status] ?? status.charAt(0).toUpperCase() + status.slice(1)}
			</Badge>
		)
	}
	const sats = Number.parseInt(tagValue(tags, 'amount') ?? '', 10)
	if (!(sats > 0)) return null
	if (type === 'payment_request') {
		return (
			<Badge variant="outline" className={BADGE}>
				Request: {sats.toLocaleString()} sats
			</Badge>
		)
	}
	if (type === 'payment') {
		return (
			<Badge variant="outline" className={cn(BADGE, 'border-green-300 bg-green-100 text-green-800')}>
				Paid: {sats.toLocaleString()} sats
			</Badge>
		)
	}
	return null
}

function PaymentProof({ preimage, onCopy }: { preimage: string; onCopy: () => void }) {
	return (
		<div className="space-y-3">
			<p className="flex items-center gap-2 text-sm font-medium text-green-700">
				<CheckCircle className="w-4 h-4" /> Payment Verified
			</p>
			<div className="space-y-2 rounded-lg border border-green-200 bg-green-50 p-3">
				<div className="flex items-center justify-between">
					<span className="text-xs font-medium uppercase tracking-wide text-green-700">Payment Proof (Preimage)</span>
					<Button
						variant="ghost"
						size="sm"
						aria-label="Copy preimage"
						className="h-6 px-2 text-green-700 hover:bg-green-100 hover:text-green-900"
						onClick={onCopy}
					>
						<Copy className="h-3 w-3" />
					</Button>
				</div>
				<code className="block break-all rounded border border-green-200 bg-white px-2 py-1 font-mono text-xs text-green-700">
					{preimage}
				</code>
			</div>
		</div>
	)
}

function ShippingFacts({ tracking, carrier }: { tracking?: string; carrier?: string }) {
	return (
		<dl className="space-y-2 text-sm">
			{tracking && (
				<div>
					<dt className="inline font-bold">Tracking:</dt> <dd className="inline">{tracking}</dd>
				</div>
			)}
			{carrier && (
				<div>
					<dt className="inline font-bold">Carrier:</dt> <dd className="inline">{carrier}</dd>
				</div>
			)}
		</dl>
	)
}

/** One event in an order's timeline: status change, shipping update, invoice, receipt or message. */
export function TimelineEventCard({ event, title, icon, type, timelineIndex }: TimelineEventCardProps) {
	const { tags, content } = event
	const shaded = SHADED.has(type)
	const badge = headerBadge(type, tags)

	// Receipt payment tag: ["payment", "<medium>", "<medium-reference>", "<proof>"]
	const preimage = type === 'payment' && badge ? tagValue(tags, 'payment', 3) : undefined
	const tracking = type === 'shipping' ? tagValue(tags, 'tracking') : undefined
	const carrier = type === 'shipping' ? tagValue(tags, 'carrier') : undefined
	const hasBody = Boolean(content || preimage || tracking || carrier)

	const heading = (
		<div className="flex items-center gap-2">
			<span className="flex h-6 w-6 items-center justify-center rounded-full bg-gray-200 text-xs font-bold text-gray-600">
				{timelineIndex}
			</span>
			{icon}
			<CardTitle className="text-lg">{title}</CardTitle>
		</div>
	)

	return (
		<Card>
			{shaded ? (
				<CardHeader className="p-0">
					<div className="flex flex-col gap-4 rounded-t-xl bg-gray-50 p-4 sm:flex-row sm:items-center sm:justify-between">
						{heading}
						{badge}
					</div>
				</CardHeader>
			) : (
				<CardHeader className="pb-3">
					{heading}
					{badge && <div className="mt-2">{badge}</div>}
				</CardHeader>
			)}
			{shaded && hasBody && (
				<CardContent className="space-y-4 pt-4">
					{content && <p className="text-gray-700">{content}</p>}
					{(tracking || carrier) && <ShippingFacts tracking={tracking} carrier={carrier} />}
					{preimage && <PaymentProof preimage={preimage} onCopy={() => copyToClipboard(preimage, 'Preimage copied to clipboard')} />}
				</CardContent>
			)}
			{!shaded && content && (
				<CardContent className="pt-0">
					<p className="text-gray-700">{content}</p>
				</CardContent>
			)}
			<CardFooter className={cn('flex justify-center', shaded && 'pt-4')}>
				<time className="text-xs text-muted-foreground">{new Date((event.created_at || 0) * 1000).toLocaleString()}</time>
			</CardFooter>
		</Card>
	)
}
