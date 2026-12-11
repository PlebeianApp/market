import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

export type CatalogSort = 'alphabetical' | 'alphabetical-reverse' | 'newest' | 'oldest' | 'recently-updated' | 'least-updated'

const LABELS: Record<CatalogSort, string> = {
	alphabetical: 'Alphabetically (A-Z)',
	'alphabetical-reverse': 'Alphabetically (Z-A)',
	newest: 'Newest First',
	oldest: 'Oldest First',
	'recently-updated': 'Recently Updated',
	'least-updated': 'Least Recently Updated',
}

/** Sort control for the dashboard's catalog lists (products, collections). */
export function CatalogSortSelect({
	value,
	onChange,
	options,
	className,
}: {
	value: CatalogSort
	onChange: (next: CatalogSort) => void
	options: readonly CatalogSort[]
	className?: string
}) {
	return (
		<Select value={value} onValueChange={(v) => onChange(v as CatalogSort)}>
			<SelectTrigger className={className}>
				<SelectValue placeholder="Order By" />
			</SelectTrigger>
			<SelectContent>
				{options.map((key) => (
					<SelectItem key={key} value={key}>
						{LABELS[key]}
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	)
}

/**
 * Sort Nostr events for a catalog list. Replaceable events carry one
 * timestamp, so "updated" orders are the same as created-at orders.
 */
export function sortCatalog<T extends { created_at?: number }>(items: readonly T[], sort: CatalogSort, title: (item: T) => string): T[] {
	const byTitle = (a: T, b: T) => title(a).toLowerCase().localeCompare(title(b).toLowerCase())
	const byTime = (a: T, b: T) => (a.created_at || 0) - (b.created_at || 0)
	const compare: Record<CatalogSort, (a: T, b: T) => number> = {
		alphabetical: byTitle,
		'alphabetical-reverse': (a, b) => byTitle(b, a),
		oldest: byTime,
		'least-updated': byTime,
		newest: (a, b) => byTime(b, a),
		'recently-updated': (a, b) => byTime(b, a),
	}
	return [...items].sort(compare[sort])
}
