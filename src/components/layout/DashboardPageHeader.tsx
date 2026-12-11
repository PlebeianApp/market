import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

interface DashboardPageHeaderProps {
	title: ReactNode
	description?: ReactNode
	icon?: LucideIcon
	/** Shown on the right, usually the page's main action. */
	children?: ReactNode
}

/**
 * A dashboard page's own title bar, pinned to the top of the page panel on
 * desktop. Phones already show the title in the dashboard's top bar, so it is
 * hidden there.
 */
export function DashboardPageHeader({ title, description, icon: Icon, children }: DashboardPageHeaderProps) {
	return (
		<header className="sticky top-0 z-10 hidden items-center justify-between gap-4 border-b bg-white px-6 py-4 lg:flex">
			<div className="flex items-center gap-3">
				{Icon && <Icon className="size-6 text-muted-foreground" />}
				<hgroup>
					<h1 className="text-2xl font-bold">{title}</h1>
					{description && <p className="text-sm text-muted-foreground">{description}</p>}
				</hgroup>
			</div>
			{children}
		</header>
	)
}
