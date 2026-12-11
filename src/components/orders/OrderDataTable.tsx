import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useBreakpoint } from '@/hooks/useBreakpoint'
import type { OrderWithRelatedEvents } from '@/queries/orders'
import { useNavigate } from '@tanstack/react-router'
import type { Cell, ColumnDef, FilterFn } from '@tanstack/react-table'
import { flexRender, getCoreRowModel, getFilteredRowModel, getSortedRowModel, useReactTable } from '@tanstack/react-table'
import { ArrowDownNarrowWide, ArrowUpNarrowWide, CheckCircle, Circle, Clock, Filter, Loader, Loader2, XCircle } from 'lucide-react'
import { Fragment, useState, type ReactNode } from 'react'

type Option = { value: string; label: string; icon: ReactNode }

const ORDER_BY_OPTIONS: Option[] = [
	{ value: 'newest', label: 'Newest First', icon: <ArrowDownNarrowWide className="h-4 w-4" /> },
	{ value: 'oldest', label: 'Oldest First', icon: <ArrowUpNarrowWide className="h-4 w-4" /> },
	{ value: 'recently-updated', label: 'Recently Updated', icon: <ArrowDownNarrowWide className="h-4 w-4" /> },
	{ value: 'least-updated', label: 'Least Recently Updated', icon: <ArrowUpNarrowWide className="h-4 w-4" /> },
]

const STATUS_OPTIONS: Option[] = [
	{ value: 'any', label: 'Any Status', icon: <Filter className="h-4 w-4" /> },
	{ value: 'pending', label: 'Pending', icon: <Clock className="h-4 w-4" /> },
	{ value: 'confirmed', label: 'Confirmed', icon: <CheckCircle className="h-4 w-4" /> },
	{ value: 'processing', label: 'Processing', icon: <Loader className="h-4 w-4" /> },
	{ value: 'completed', label: 'Completed', icon: <Circle className="h-4 w-4 fill-current" /> },
	{ value: 'cancelled', label: 'Cancelled', icon: <XCircle className="h-4 w-4" /> },
]

/**
 * Search matches the raw column value or, failing that, the rendered cell,
 * so a buyer's display name (resolved inside the cell) is searchable too.
 */
const matchesSearch: FilterFn<unknown> = (row, columnId, query: string) => {
	const needle = query.toLowerCase()
	const raw = String(row.getValue(columnId) ?? '').toLowerCase()
	if (raw.includes(needle)) return true
	const cell = row.getVisibleCells().find((c) => c.column.id === columnId)
	return String(cell?.renderValue() ?? '')
		.toLowerCase()
		.includes(needle)
}

function OptionSelect({
	value,
	onChange,
	options,
	placeholder,
	compact,
}: {
	value: string
	onChange: (value: string) => void
	options: Option[]
	placeholder: string
	compact: boolean
}) {
	const current = options.find((o) => o.value === value) ?? options[0]
	return (
		<Select value={value} onValueChange={onChange}>
			{compact ? (
				<Tooltip>
					<TooltipTrigger asChild>
						<SelectTrigger className="w-10 justify-center px-0">{current.icon}</SelectTrigger>
					</TooltipTrigger>
					<TooltipContent side="bottom">{current.label}</TooltipContent>
				</Tooltip>
			) : (
				<SelectTrigger className="w-auto">
					<SelectValue placeholder={placeholder} />
				</SelectTrigger>
			)}
			<SelectContent>
				{options.map((o) => (
					<SelectItem key={o.value} value={o.value}>
						{o.icon}
						{o.label}
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	)
}

/** Header text for a cell in the stacked layout. Falls back to the column id, spaced out. */
const labelOf = <T,>(cell: Cell<T, unknown>) => {
	const header = cell.column.columnDef.header
	return typeof header === 'string' ? header : cell.column.id.replace(/([A-Z])/g, ' $1').trim()
}

interface OrderDataTableProps<TData> {
	data: TData[]
	columns: ColumnDef<TData, any>[]
	heading?: ReactNode
	isLoading?: boolean
	filterColumn?: string
	showStatusFilter?: boolean
	onStatusFilterChange?: (value: string) => void
	statusFilter?: string
	showSearch?: boolean
	showOrderBy?: boolean
	onOrderByChange?: (value: string) => void
	orderBy?: string
	emptyMessage?: string
}

/** Orders as clickable cards: a grid row on wide screens, stacked label/value pairs below that. */
export function OrderDataTable<TData>({
	data,
	columns,
	heading,
	isLoading = false,
	showStatusFilter = false,
	onStatusFilterChange,
	statusFilter = 'any',
	showSearch = true,
	showOrderBy = false,
	onOrderByChange,
	orderBy = 'newest',
	emptyMessage = 'No orders found.',
}: OrderDataTableProps<TData>) {
	const [search, setSearch] = useState('')
	const navigate = useNavigate()
	const compact = useBreakpoint() !== 'xl'

	const table = useReactTable({
		data,
		columns,
		state: { globalFilter: search },
		onGlobalFilterChange: setSearch,
		globalFilterFn: matchesSearch as FilterFn<TData>,
		getCoreRowModel: getCoreRowModel(),
		getSortedRowModel: getSortedRowModel(),
		getFilteredRowModel: getFilteredRowModel(),
	})
	const rows = table.getRowModel().rows

	return (
		<div className="flex h-full flex-col">
			<div className="sticky top-[12.75rem] z-20 flex flex-col gap-4 border-b bg-white px-4 py-4 shadow-sm lg:top-0 lg:flex-row lg:items-center lg:justify-between xl:px-6">
				{heading && <div className="hidden flex-1 lg:block">{heading}</div>}
				<div className="flex w-full items-center justify-end gap-2 sm:gap-4 lg:w-auto">
					{showSearch && (
						<Input
							placeholder="Search by Order ID or Buyer..."
							value={search}
							onChange={(e) => setSearch(e.target.value)}
							className="w-full sm:max-w-xs"
						/>
					)}
					{showOrderBy && onOrderByChange && (
						<OptionSelect value={orderBy} onChange={onOrderByChange} options={ORDER_BY_OPTIONS} placeholder="Order By" compact={compact} />
					)}
					{showStatusFilter && onStatusFilterChange && (
						<OptionSelect
							value={statusFilter}
							onChange={onStatusFilterChange}
							options={STATUS_OPTIONS}
							placeholder="Any Status"
							compact={compact}
						/>
					)}
				</div>
			</div>

			<div className="flex-1 overflow-y-auto pb-4">
				{isLoading ? (
					<div className="mt-8 flex h-full items-center justify-center gap-2">
						<Loader2 className="h-8 w-8 animate-spin text-primary" />
						<p>Loading sales...</p>
					</div>
				) : rows.length === 0 ? (
					<div className="px-4 xl:px-6">
						<Card className="mt-4 rounded-md border p-6 text-center">{emptyMessage}</Card>
					</div>
				) : (
					<div className="space-y-4 px-4 pt-4 xl:px-6">
						{rows.map((row) => {
							const orderId = (row.original as OrderWithRelatedEvents).order.id || 'unknown'
							const cells = row.getVisibleCells()
							const render = (cell: (typeof cells)[number]) => flexRender(cell.column.columnDef.cell, cell.getContext())
							const idCell = cells.find((c) => c.column.id === 'orderId')
							const actionsCell = cells.find((c) => c.column.id === 'actions')
							const rest = cells.filter((c) => c !== idCell && c !== actionsCell)

							return (
								<Card
									key={row.id}
									onClick={() => navigate({ to: '/dashboard/orders/$orderId', params: { orderId } })}
									className="cursor-pointer hover:bg-muted/50"
									data-state={row.getIsSelected() ? 'selected' : undefined}
								>
									<div className="p-4 text-sm xl:hidden">
										<header className="mb-4 flex items-center justify-between">
											{idCell && <span className="font-medium">{render(idCell)}</span>}
											{actionsCell && render(actionsCell)}
										</header>
										<dl className="grid grid-cols-[auto_1fr] gap-3">
											{rest.map((cell) => (
												<Fragment key={cell.id}>
													<dt className="font-medium text-gray-600 capitalize">{labelOf(cell)}:</dt>
													<dd className="min-w-0 text-right">{render(cell)}</dd>
												</Fragment>
											))}
										</dl>
									</div>
									<div className="hidden items-center gap-4 p-4 xl:grid xl:grid-cols-[repeat(4,minmax(0,1fr))_auto]">
										{cells.map((cell) => (
											<div key={cell.id}>{render(cell)}</div>
										))}
									</div>
								</Card>
							)
						})}
					</div>
				)}
			</div>
		</div>
	)
}
