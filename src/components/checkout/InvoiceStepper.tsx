import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { ChevronLeft, ChevronRight } from 'lucide-react'

interface InvoiceStepperProps {
	index: number
	total: number
	onNavigate?: (index: number) => void
	size?: 'sm' | 'default'
	className?: string
}

/** Previous / Next between a checkout's invoices. Renders nothing for a single invoice. */
export function InvoiceStepper({ index, total, onNavigate, size = 'default', className }: InvoiceStepperProps) {
	if (total < 2) return null
	return (
		<nav aria-label="Invoices" className={cn('flex gap-2 [&>*]:flex-1', className)}>
			<Button variant="outline" size={size} disabled={index <= 0} onClick={() => onNavigate?.(index - 1)}>
				<ChevronLeft className="size-4" />
				Previous
			</Button>
			<Button variant="outline" size={size} disabled={index >= total - 1} onClick={() => onNavigate?.(index + 1)}>
				Next
				<ChevronRight className="size-4" />
			</Button>
		</nav>
	)
}
