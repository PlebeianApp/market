import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { DashboardPageHeader } from '@/components/layout/DashboardPageHeader'
import { CatalogSortSelect, type CatalogSort } from './CatalogSortSelect'

type CatalogToolbarProps = {
	title: string
	sort: CatalogSort
	onSort: (next: CatalogSort) => void
	sortOptions: readonly CatalogSort[]
	createLabel: string
	/** Icon class for the create button, e.g. `i-product`. */
	createIcon: string
	onCreate: () => void
	/** Test id for the create button; the mobile copy gets a `-mobile` suffix. */
	testId: string
}

/**
 * Title, sort control and create button for a dashboard catalog list. On
 * large screens it sits in a sticky bar; on small screens it stacks above the
 * list.
 */
export function CatalogToolbar({ title, sort, onSort, sortOptions, createLabel, createIcon, onCreate, testId }: CatalogToolbarProps) {
	const icon = <span className={`${createIcon} h-5 w-5`} />
	return (
		<>
			<DashboardPageHeader title={title}>
				<div className="flex items-center gap-4">
					<CatalogSortSelect value={sort} onChange={onSort} options={sortOptions} className="w-56" />
					<Button
						onClick={onCreate}
						data-testid={testId}
						className="flex items-center gap-2 bg-neutral-800 px-4 py-2 text-sm font-semibold text-white hover:bg-neutral-700"
					>
						{icon}
						{createLabel}
					</Button>
				</div>
			</DashboardPageHeader>
			<div className="space-y-4 px-4 pt-4 lg:hidden">
				<CatalogSortSelect value={sort} onChange={onSort} options={sortOptions} className="w-full" />
				<Button
					onClick={onCreate}
					data-testid={`${testId}-mobile`}
					className="flex w-full items-center justify-center gap-2 rounded-t-md rounded-b-none border-b border-neutral-600 bg-neutral-800 py-3 text-base font-semibold text-white hover:bg-neutral-700"
				>
					{icon}
					{createLabel}
				</Button>
			</div>
		</>
	)
}

/** Centred message for an empty, loading or failed list. */
export function ListNotice({ tone = 'muted', children }: { tone?: 'muted' | 'error'; children: ReactNode }) {
	return <div className={`mt-4 p-6 text-center ${tone === 'error' ? 'text-red-600' : 'text-gray-500'}`}>{children}</div>
}
