import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import type { PaymentInvoiceData } from '@/lib/types/invoice'
import { cn } from '@/lib/utils'
import { Check, Clock, CreditCard, SkipForward, Users } from 'lucide-react'
import type { ReactNode } from 'react'

interface PaymentSummaryProps {
	invoices: PaymentInvoiceData[]
	currentIndex: number
	onSelectInvoice: (index: number) => void
}

const sats = (n: number) => `${Math.round(n).toLocaleString()} sats`

const sumWhere = (list: PaymentInvoiceData[], status: PaymentInvoiceData['status']) =>
	list.reduce((acc, inv) => (inv.status === status ? { count: acc.count + 1, amount: acc.amount + inv.amount } : acc), {
		count: 0,
		amount: 0,
	})

/** Row colouring: the selected invoice wins, then its status. */
function rowTone(invoice: PaymentInvoiceData, selected: boolean) {
	if (selected) return 'border-pink-300 bg-pink-50 shadow-sm'
	if (invoice.status === 'paid') return 'border-green-200 bg-green-50'
	if (invoice.status === 'skipped') return 'border-orange-200 bg-orange-50'
	return 'border-gray-200 bg-white hover:bg-gray-50'
}

function minutesLeft(expiresAt: number) {
	return Math.max(0, Math.floor((expiresAt - Date.now()) / 60_000))
}

function Line({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
	return (
		<div className={cn('flex justify-between text-sm', className)}>
			<dt>{label}</dt>
			<dd className="font-medium">{children}</dd>
		</div>
	)
}

function InvoiceRow({ invoice, selected, onSelect }: { invoice: PaymentInvoiceData; selected: boolean; onSelect: () => void }) {
	const v4v = invoice.type === 'v4v'
	const KindIcon = v4v ? Users : CreditCard
	const { status } = invoice
	return (
		<button
			type="button"
			onClick={onSelect}
			aria-current={selected || undefined}
			className={cn('grid w-full gap-1 rounded-lg border p-3 text-left transition-all', rowTone(invoice, selected))}
		>
			<span className="flex items-center gap-2 text-sm font-medium">
				<KindIcon className={cn('size-4', v4v ? 'text-purple-600' : 'text-blue-600')} />
				<span className="truncate">{invoice.recipientName}</span>
				{status === 'paid' && <Check className="size-4 text-green-600" />}
				{status === 'skipped' && <SkipForward className="size-4 text-orange-600" />}
			</span>
			<span className="flex items-center justify-between">
				<span className="text-xs text-gray-500">{v4v ? 'V4V Payment' : 'Merchant Payment'}</span>
				<span className="text-right">
					<span className="block text-sm font-medium">{sats(invoice.amount)}</span>
					{status === 'paid' && <span className="block text-xs text-green-600">Paid</span>}
					{status === 'skipped' && <span className="block text-xs text-orange-600">Skipped</span>}
					{status === 'pending' && invoice.expiresAt && (
						<span className="flex items-center justify-end gap-1 text-xs text-gray-500">
							<Clock className="size-3" />
							{`${minutesLeft(invoice.expiresAt)}m`}
						</span>
					)}
				</span>
			</span>
		</button>
	)
}

/**
 * Checkout's side panel during payment: running totals and the list of
 * invoices to pay. On phones the totals come first; on desktop the list does.
 */
export function PaymentSummary({ invoices, currentIndex, onSelectInvoice }: PaymentSummaryProps) {
	const n = invoices.length
	const paid = sumWhere(invoices, 'paid')
	const skipped = sumWhere(invoices, 'skipped')
	const total = invoices.reduce((t, inv) => t + inv.amount, 0)

	return (
		<div className="flex flex-col gap-4 lg:flex-col-reverse">
			<Card>
				<CardHeader className="pb-2">
					<CardTitle className="text-sm">Payment Summary</CardTitle>
				</CardHeader>
				<CardContent className="p-6">
					<dl className="space-y-2">
						<Line label="Paid">{`${paid.count}/${n}`}</Line>
						{skipped.count > 0 && <Line label="Skipped">{`${skipped.count}/${n}`}</Line>}
						<Line label="Completed">
							<span className="text-green-600">{sats(paid.amount)}</span>
						</Line>
						{skipped.amount > 0 && (
							<Line label="Skipped Amount">
								<span className="text-orange-600">{sats(skipped.amount)}</span>
							</Line>
						)}
						<Line label="Remaining">{sats(total - paid.amount - skipped.amount)}</Line>
						<Line label="Total" className="border-t pt-2 text-base">
							{sats(total)}
						</Line>
					</dl>
				</CardContent>
			</Card>
			<Card>
				<CardHeader className="pb-2">
					<CardTitle className="text-sm">{`All Payments (${n})`}</CardTitle>
				</CardHeader>
				<CardContent className="space-y-1 p-6">
					{invoices.map((invoice, i) => (
						<InvoiceRow key={invoice.id} invoice={invoice} selected={i === currentIndex} onSelect={() => onSelectInvoice(i)} />
					))}
				</CardContent>
			</Card>
		</div>
	)
}
