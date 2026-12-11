import { Card } from '@/components/ui/card'
import { notificationStore } from '@/lib/stores/notifications'
import { cn } from '@/lib/utils'
import { Link } from '@tanstack/react-router'
import { useStore } from '@tanstack/react-store'
import { MessageSquareText } from 'lucide-react'
import { UserCard } from '../UserCard'

export interface ConversationItemData {
	pubkey: string
	profile: { displayName?: string; name?: string; avatar?: string } | undefined
	lastMessageAt: number | undefined
	lastMessageSnippet: string
	lastMessageKind: number | undefined
	isUnread?: boolean
}

/** One inbox row: who, when, the latest message, and how many are unread. */
export function ConversationListItem({ conversation }: { conversation: ConversationItemData }) {
	const { pubkey, lastMessageAt, lastMessageSnippet } = conversation
	const unread = useStore(notificationStore, (s) => s.unseenByConversation[pubkey] ?? 0)

	return (
		<Link to={`/dashboard/sales/messages/${pubkey}`} className="block" activeProps={{ className: 'rounded-lg bg-muted/20' }}>
			<Card className="relative flex flex-row items-center gap-4 p-4 transition-colors hover:bg-muted/50">
				<MessageSquareText className="size-10 shrink-0 rounded-full bg-muted p-2 text-muted-foreground" />
				<div className="grid min-w-0 flex-1 gap-1 sm:grid-cols-[1fr_auto] sm:items-center">
					<UserCard pubkey={pubkey} size="sm" onPress="none" />
					{lastMessageAt && (
						<time
							dateTime={new Date(lastMessageAt * 1000).toISOString()}
							className="order-last justify-self-end text-xs whitespace-nowrap text-muted-foreground sm:order-none"
						>
							{new Date(lastMessageAt * 1000).toLocaleString()}
						</time>
					)}
					<p className={cn('pr-12 text-sm break-words sm:col-span-2', unread ? 'font-semibold text-foreground' : 'text-muted-foreground')}>
						{lastMessageSnippet}
					</p>
				</div>
				{unread > 0 && (
					<span className="absolute top-2 right-2 inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-pink-500 px-2 text-xs font-bold text-white">
						{unread > 99 ? '99+' : unread}
					</span>
				)}
			</Card>
		</Link>
	)
}
