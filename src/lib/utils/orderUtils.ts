import { ORDER_STATUS, SHIPPING_STATUS } from '../schemas/order'
import type { OrderWithRelatedEvents } from '@/queries/orders'
import { getShippingStatus, getOrderStatus } from '@/queries/orders'

// Invoice-related types for order utility functions
export interface InvoiceData {
	id: string
	orderId: string
	sellerPubkey: string
	amountSats: number
	status: 'pending' | 'paid' | 'expired' | 'failed'
	bolt11?: string
	createdAt: number
	expiresAt?: number
	type: 'merchant' | 'v4v'
}

export interface OrderInvoiceSet {
	orderId: string
	invoices: InvoiceData[]
	totalAmount: number
	merchantAmount: number
	v4vAmount: number
	status: 'pending' | 'partial' | 'complete' | 'failed'
}

/**
 * Create invoice data object
 */
export function createInvoiceData(
	orderId: string,
	sellerPubkey: string,
	amountSats: number,
	type: 'merchant' | 'v4v' = 'merchant',
	bolt11?: string,
): InvoiceData {
	const now = Math.floor(Date.now() / 1000)

	return {
		id: `${orderId}-${type}-${sellerPubkey}`,
		orderId,
		sellerPubkey,
		amountSats,
		status: 'pending',
		bolt11,
		createdAt: now,
		expiresAt: bolt11 ? now + 3600 : undefined, // 1 hour expiry for invoices
		type,
	}
}

/**
 * Create an order invoice set with merchant and V4V invoices
 */
export function createOrderInvoiceSet(
	orderId: string,
	merchantPubkey: string,
	merchantAmount: number,
	v4vRecipients: Array<{ pubkey: string; amount: number }> = [],
): OrderInvoiceSet {
	const invoices: InvoiceData[] = []

	// Add merchant invoice
	if (merchantAmount > 0) {
		invoices.push(createInvoiceData(orderId, merchantPubkey, merchantAmount, 'merchant'))
	}

	// Add V4V invoices
	v4vRecipients.forEach((recipient) => {
		if (recipient.amount > 0) {
			invoices.push(createInvoiceData(orderId, recipient.pubkey, recipient.amount, 'v4v'))
		}
	})

	const totalAmount = merchantAmount + v4vRecipients.reduce((sum, r) => sum + r.amount, 0)
	const v4vAmount = v4vRecipients.reduce((sum, r) => sum + r.amount, 0)

	return {
		orderId,
		invoices,
		totalAmount,
		merchantAmount,
		v4vAmount,
		status: 'pending',
	}
}

/**
 * Update the status of a specific invoice in an invoice set
 */
export function updateInvoiceStatus(invoiceSet: OrderInvoiceSet, invoiceId: string, status: InvoiceData['status']): OrderInvoiceSet {
	const updatedInvoices = invoiceSet.invoices.map((invoice) => (invoice.id === invoiceId ? { ...invoice, status } : invoice))

	// Determine overall status
	const paidInvoices = updatedInvoices.filter((inv) => inv.status === 'paid')
	const failedInvoices = updatedInvoices.filter((inv) => inv.status === 'failed')

	let overallStatus: OrderInvoiceSet['status'] = 'pending'

	if (paidInvoices.length === updatedInvoices.length) {
		overallStatus = 'complete'
	} else if (failedInvoices.length === updatedInvoices.length) {
		overallStatus = 'failed'
	} else if (paidInvoices.length > 0) {
		overallStatus = 'partial'
	}

	return {
		...invoiceSet,
		invoices: updatedInvoices,
		status: overallStatus,
	}
}

type StatusKey = (typeof ORDER_STATUS)[keyof typeof ORDER_STATUS] | 'shipped'

/** Order status, with "processing and shipped" reported as its own `shipped` step. */
const statusKey = (order: OrderWithRelatedEvents): StatusKey | undefined => {
	const status = getOrderStatus(order) as StatusKey | undefined
	return status === ORDER_STATUS.PROCESSING && getShippingStatus(order) === SHIPPING_STATUS.SHIPPED ? 'shipped' : status
}

const BUYER_MESSAGES: Record<StatusKey, string> = {
	[ORDER_STATUS.PENDING]: 'Awaiting seller confirmation of your payment.',
	[ORDER_STATUS.CONFIRMED]: 'Order has been confirmed. The seller will confirm that they are processing the item(s) for shipment.',
	[ORDER_STATUS.PROCESSING]: 'Your item is being prepared for shipment. The seller will confirm once the item(s) are on the way.',
	shipped: 'Your item(s) are on the way. Click "Received" once the package arrives to complete the order.',
	[ORDER_STATUS.COMPLETED]: 'Order completed successfully!',
	[ORDER_STATUS.CANCELLED]: 'This order has been cancelled.',
}

const SELLER_MESSAGES: Record<StatusKey, string> = {
	[ORDER_STATUS.PENDING]: 'Verify the payment was received and shipping information was provided before pressing "Confirm".',
	[ORDER_STATUS.CONFIRMED]: 'Order has been confirmed. Press "Process Order" to confirm you are preparing the item(s) for shipment.',
	[ORDER_STATUS.PROCESSING]:
		'Item is getting ready for shipment. Mark as shipped when you send it to the buyer. Include a shipment tracking number if available.',
	shipped: 'Waiting for the buyer to confirm reception of the order.',
	[ORDER_STATUS.COMPLETED]: 'Order completed successfully. The buyer confirmed they received the order.',
	[ORDER_STATUS.CANCELLED]: 'This order has been cancelled.',
}

/** What the buyer or seller should know (or do) at the order's current step. */
export const getStatusMessaging = (order: OrderWithRelatedEvents, isBuyer: boolean): string | undefined => {
	const key = statusKey(order)
	return key && (isBuyer ? BUYER_MESSAGES : SELLER_MESSAGES)[key]
}

/** Tailwind colour family, icon and label for each step. */
const STATUS_LOOK: Record<StatusKey, { color: string; icon: 'clock' | 'tick' | 'truck' | 'cross'; label: string }> = {
	[ORDER_STATUS.PENDING]: { color: 'gray', icon: 'clock', label: 'Pending' },
	[ORDER_STATUS.CONFIRMED]: { color: 'blue', icon: 'tick', label: 'Confirmed' },
	[ORDER_STATUS.PROCESSING]: { color: 'yellow', icon: 'clock', label: 'Processing' },
	shipped: { color: 'orange', icon: 'truck', label: 'Shipped' },
	[ORDER_STATUS.COMPLETED]: { color: 'green', icon: 'tick', label: 'Completed' },
	[ORDER_STATUS.CANCELLED]: { color: 'red', icon: 'cross', label: 'Cancelled' },
}

// Tailwind only ships classes it can see written out in full, so spell each one.
const SWATCHES: Record<string, { bg: string; header: string; text: string }> = {
	gray: { bg: 'bg-gray-100', header: 'bg-gray-100/30', text: 'text-gray-800' },
	blue: { bg: 'bg-blue-100', header: 'bg-blue-100/30', text: 'text-blue-800' },
	yellow: { bg: 'bg-yellow-100', header: 'bg-yellow-100/30', text: 'text-yellow-800' },
	orange: { bg: 'bg-orange-100', header: 'bg-orange-100/30', text: 'text-orange-800' },
	green: { bg: 'bg-green-100', header: 'bg-green-100/30', text: 'text-green-800' },
	red: { bg: 'bg-red-100', header: 'bg-red-100/30', text: 'text-red-800' },
}

/** Badge and header styling for the order's current step. */
export const getStatusStyles = (order: OrderWithRelatedEvents) => {
	const look = STATUS_LOOK[statusKey(order) as StatusKey]
	if (!look) return undefined
	const { color, icon, label } = look
	const swatch = SWATCHES[color]
	return { bgColor: swatch.bg, headerBgColor: swatch.header, textColor: swatch.text, iconName: icon, label }
}
