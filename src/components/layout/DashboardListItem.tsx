import { ChevronLeftIcon, WalletIcon, XIcon } from 'lucide-react'
import type { HTMLAttributes, ReactNode, Ref } from 'react'
import { Card } from '@/components/ui/card'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { cn } from '@/lib/utils'

export interface DashboardListItemProps extends HTMLAttributes<HTMLDivElement> {
	isOpen: boolean
	onOpenChange: (open: boolean) => void
	/** The always-visible summary row. */
	triggerContent: ReactNode
	/** Buttons beside the open/close marker; clicks on them should not toggle the row. */
	actions?: ReactNode
	/** Fades the row and blocks input while its delete is in flight. */
	isDeleting?: boolean
	/** Leading badge; `false` hides it, `undefined` shows a wallet. */
	icon?: ReactNode | false
	/** Show an X when open instead of turning the chevron. */
	useCloseIcon?: boolean
	children: ReactNode
	ref?: Ref<HTMLDivElement>
}

const MARKER = 'h-5 w-5 shrink-0 text-muted-foreground transition-transform duration-200'

/** A dashboard row that expands to show its details. */
export function DashboardListItem({
	isOpen,
	onOpenChange,
	triggerContent,
	actions,
	isDeleting,
	icon,
	useCloseIcon,
	children,
	className,
	ref,
	...props
}: DashboardListItemProps) {
	const marker =
		useCloseIcon && isOpen ? (
			<XIcon className={MARKER} />
		) : (
			<ChevronLeftIcon className={cn(MARKER, isOpen && !useCloseIcon && '-rotate-90')} />
		)

	return (
		<Collapsible open={isOpen} onOpenChange={onOpenChange} className="space-y-2">
			<Card ref={ref} className={cn(isDeleting && 'pointer-events-none opacity-50', className)} {...props}>
				<CollapsibleTrigger asChild>
					<div className="group flex cursor-pointer items-center justify-between rounded-lg p-4">
						<div className="flex min-w-0 flex-1 items-center gap-4 overflow-hidden">
							{icon !== false && <div className="shrink-0 rounded-full bg-muted p-2">{icon ?? <WalletIcon className="h-6 w-6" />}</div>}
							<div className="min-w-0 flex-1 overflow-hidden">{triggerContent}</div>
						</div>
						<div className="ml-2 flex shrink-0 items-center gap-2">
							{actions}
							{marker}
						</div>
					</div>
				</CollapsibleTrigger>
				<CollapsibleContent>
					<div className="p-4 pt-0">{children}</div>
				</CollapsibleContent>
			</Card>
		</Collapsible>
	)
}
