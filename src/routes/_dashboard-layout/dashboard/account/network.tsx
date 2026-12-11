import { RelayManager } from '@/components/ui/relay-manager'
import { useDashboardTitle } from '@/routes/_dashboard-layout'
import { createFileRoute } from '@tanstack/react-router'
import { Globe } from 'lucide-react'

export const Route = createFileRoute('/_dashboard-layout/dashboard/account/network')({
	component: NetworkPage,
})

/** Relay settings. One heading: pinned to the top of the panel on desktop, inline on phones. */
function NetworkPage() {
	useDashboardTitle('Network')
	return (
		<div>
			<header className="mb-6 flex items-center gap-3 px-4 pt-4 lg:sticky lg:top-0 lg:z-10 lg:mb-0 lg:border-b lg:bg-white lg:px-6 lg:py-4">
				<Globe className="size-6 text-muted-foreground" />
				<hgroup>
					<h1 className="text-2xl font-bold">Network</h1>
					<p className="text-sm text-muted-foreground">Manage your Nostr relay connections</p>
				</hgroup>
			</header>
			<div className="p-4 lg:p-8">
				<RelayManager />
			</div>
		</div>
	)
}
