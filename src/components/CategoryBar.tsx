import { SelectableBadge } from '@/components/shared/SelectableBadge'
import type { ReactNode } from 'react'

type CategoryBarProps = {
	categories: readonly string[]
	/** The chosen category, or undefined for "All". */
	active?: string
	onPick: (category: string | undefined) => void
	/** Controls shown at the right-hand end of the bar. */
	actions?: ReactNode
}

/** Sticky row of category chips under a banner. Picking the active chip again clears it. */
export function CategoryBar({ categories, active, onPick, actions }: CategoryBarProps) {
	const chip = (label: string, value: string | undefined) => (
		<SelectableBadge
			key={label}
			isSelected={active === value}
			className="cursor-pointer transition-colors"
			onClick={() => onPick(value !== undefined && value === active ? undefined : value)}
		>
			{label}
		</SelectableBadge>
	)

	return (
		<div className="sticky top-0 z-20 border-b bg-neutral-950 shadow-sm">
			<div className="flex items-center justify-between gap-4 px-4 py-3">
				<div className="flex-1 overflow-x-auto">
					<div className="flex min-w-max items-center gap-2">
						{chip('All', undefined)}
						{categories.map((name) => chip(name, name))}
					</div>
				</div>
				{actions && <div className="flex items-center gap-3">{actions}</div>}
			</div>
		</div>
	)
}
