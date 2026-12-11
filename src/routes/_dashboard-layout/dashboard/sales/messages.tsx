import { ConversationListItem } from '@/components/messages/ConversationListItem'
import { authStore } from '@/lib/stores/auth'
import { DashboardPageHeader } from '@/components/layout/DashboardPageHeader'
import { notificationActions } from '@/lib/stores/notifications'
import { useConversationsList } from '@/queries/messages'
import { useDashboardTitle } from '@/routes/_dashboard-layout'
import { createFileRoute, Outlet, useMatchRoute } from '@tanstack/react-router'
import { useStore } from '@tanstack/react-store'
import { Loader2, MessageSquareText } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'

export const Route = createFileRoute('/_dashboard-layout/dashboard/sales/messages')({
	component: MessagesRoute,
})

/** The inbox at `/messages`; a single chat at `/messages/$pubkey` renders through the outlet instead. */
function MessagesRoute() {
	const { user } = useStore(authStore)
	const inChat = useMatchRoute()({ to: '/dashboard/sales/messages/$pubkey', fuzzy: true })

	if (!user) return <p className="p-6 text-center">Please log in to view your messages.</p>
	return inChat ? <Outlet /> : <Inbox />
}

function Inbox() {
	useDashboardTitle('Messages')
	const { data: conversations = [], isLoading, error } = useConversationsList()

	// Opening the inbox counts as having seen every new message.
	useEffect(() => {
		notificationActions.markMessagesSeen()
	}, [])

	let body: ReactNode
	if (isLoading) {
		body = (
			<div className="flex flex-col items-center gap-2 py-12">
				<Loader2 className="size-8 animate-spin text-primary" />
				<p>Loading conversations...</p>
			</div>
		)
	} else if (error) {
		body = <p className="p-4 text-center text-destructive">Error loading conversations: {error.message}</p>
	} else if (conversations.length === 0) {
		body = (
			<div className="flex min-h-52 flex-col items-center justify-center gap-1 rounded-md border p-8 text-center text-muted-foreground">
				<MessageSquareText className="mb-3 size-12" />
				<p>No conversations yet.</p>
				<p className="text-sm">Your conversations will appear here.</p>
			</div>
		)
	} else {
		body = (
			<ul className="space-y-4">
				{conversations.map((conversation) => (
					<li key={conversation.pubkey}>
						<ConversationListItem conversation={conversation} />
					</li>
				))}
			</ul>
		)
	}

	return (
		<div>
			<DashboardPageHeader title="Messages" />
			<section className="p-4 lg:p-8">{body}</section>
		</div>
	)
}
