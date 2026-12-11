import { UserCard } from '@/components/UserCard'
import { Button } from '@/components/ui/button'
import { dashboardNavigation } from '@/config/dashboardNavigation'
import { useBreakpoint } from '@/hooks/useBreakpoint'
import { authStore } from '@/lib/stores/auth'
import { notificationStore } from '@/lib/stores/notifications'
import { uiActions, uiStore } from '@/lib/stores/ui'
import { cn } from '@/lib/utils'
import { useAmIAdmin } from '@/queries/app-settings'
import { useConfigQuery } from '@/queries/config'
import { fetchProfileByIdentifier } from '@/queries/profiles'
import { profileKeys } from '@/queries/queryKeyFactory'
import { useAutoAnimate } from '@formkit/auto-animate/react'
import { useQuery } from '@tanstack/react-query'
import { createFileRoute, Link, Outlet, useLocation, useMatchRoute, useNavigate } from '@tanstack/react-router'
import { useStore } from '@tanstack/react-store'
import { useEffect, useMemo, useState } from 'react'

export const Route = createFileRoute('/_dashboard-layout')({
	component: DashboardLayout,
})

/** Shows `title` in the dashboard header while the calling page is mounted. */
export function useDashboardTitle(title: string): void {
	useEffect(() => {
		const { setDashboardTitle } = uiActions
		setDashboardTitle(title)
		return () => setDashboardTitle('')
	}, [title])
}

const MESSAGES = '/dashboard/sales/messages'

/**
 * Pages that draw their own heading and padding. Everything else gets the
 * standard padded panel with the dashboard title above it.
 */
const SELF_TITLED = new Set([
	'/dashboard/sales/sales',
	'/dashboard/sales/circular-economy',
	'/dashboard/products/products',
	'/dashboard/products/collections',
	'/dashboard/products/migration-tool',
	'/dashboard/products/receiving-payments',
	'/dashboard/products/shipping-options',
	'/dashboard/account/profile',
	'/dashboard/account/making-payments',
	'/dashboard/account/receiving-payments',
	'/dashboard/account/your-purchases',
	'/dashboard/account/network',
	'/dashboard/account/preferences',
	'/dashboard/account/vanity-url',
	'/dashboard/account/nostr-address',
	'/dashboard/app-settings/app-miscelleneous',
	'/dashboard/app-settings/team',
	'/dashboard/app-settings/blacklists',
	'/dashboard/app-settings/featured-items',
	'/dashboard/about',
])

const isSelfTitled = (path: string) => SELF_TITLED.has(path) || path.startsWith(MESSAGES)

/** Child pages and where their back control leads. A null `to` means "browser back". */
const CHILD_PAGES: { parent: string; to: string | null; label: string; mobileTo: string }[] = [
	{
		parent: '/dashboard/products/products',
		to: '/dashboard/products/products',
		label: '📦 Products',
		mobileTo: '/dashboard/products/products',
	},
	{
		parent: '/dashboard/products/collections',
		to: '/dashboard/products/collections',
		label: '🗂️ Collections',
		mobileTo: '/dashboard/products/collections',
	},
	// Orders open from both Sales and Purchases, so desktop goes back through history.
	{ parent: '/dashboard/orders', to: null, label: 'Orders', mobileTo: '/dashboard/sales/sales' },
	{ parent: MESSAGES, to: MESSAGES, label: '✉️ Messages', mobileTo: MESSAGES },
]

const childPageFor = (path: string) => CHILD_PAGES.find(({ parent }) => path.startsWith(`${parent}/`)) ?? null

const LEADING_EMOJI = /^([\uD800-\uDBFF][\uDC00-\uDFFF]|[\u2600-\u27BF])\s*/

/** Splits "📦 Products" into its emoji and its words. */
function splitEmoji(title: string): { emoji: string | null; text: string } {
	const match = title.match(LEADING_EMOJI)
	return match ? { emoji: match[1], text: title.slice(match[0].length) } : { emoji: null, text: title }
}

function LoginPrompt() {
	return (
		<div className="flex h-full flex-col items-center justify-center gap-4">
			<p className="text-lg text-muted-foreground">Please log in to view</p>
			<Button onClick={() => uiActions.openDialog('login')}>Login</Button>
		</div>
	)
}

function DashboardLayout() {
	const matchRoute = useMatchRoute()
	const navigate = useNavigate()
	const { pathname } = useLocation()
	const breakpoint = useBreakpoint()
	// Below xl the sidebar and the page take turns filling the screen.
	const isMobile = breakpoint === 'sm' || breakpoint === 'md' || breakpoint === 'lg'
	const [sidebarOpen, setSidebarOpen] = useState(true)
	const [panelsRef] = useAutoAnimate()
	const { dashboardTitle, dashboardHeaderAction } = useStore(uiStore)
	const { isAuthenticated } = useStore(authStore)
	const { unseenOrders, unseenMessages, unseenPurchases } = useStore(notificationStore)

	const { data: config } = useConfigQuery()
	const { amIAdmin, isLoading: isLoadingAdmin } = useAmIAdmin(config?.appPublicKey)

	// Hide admin-only entries once we know the visitor is not an admin.
	const navigation = useMemo(() => {
		if (isLoadingAdmin) return dashboardNavigation
		const allowed = <T extends { adminOnly?: boolean }>(entry: T) => amIAdmin || !entry.adminOnly
		return dashboardNavigation
			.filter(allowed)
			.map((section) => ({ ...section, items: section.items.filter(allowed) }))
			.filter((section) => section.items.length > 0)
	}, [amIAdmin, isLoadingAdmin])

	const unseenFor: Record<string, number> = {
		'/dashboard/sales/sales': unseenOrders,
		[MESSAGES]: unseenMessages,
		'/dashboard/account/your-purchases': unseenPurchases,
	}

	const chatPubkey = pathname.startsWith(`${MESSAGES}/`) ? pathname.split('/').pop() || null : null
	const { data: chatProfile } = useQuery({
		queryKey: profileKeys.details(chatPubkey || ''),
		queryFn: () => fetchProfileByIdentifier(chatPubkey!),
		enabled: !!chatPubkey,
	})
	const chatUserPubkey = chatProfile?.user?.pubkey

	const childPage = childPageFor(pathname)
	const showBackBar = !!childPage && !isMobile
	const showSidebar = sidebarOpen || !isMobile
	const showPage = !sidebarOpen || !isMobile

	// On phones the dashboard root shows the menu; any other page shows the page.
	useEffect(() => {
		if (isMobile) setSidebarOpen(pathname === '/dashboard')
	}, [pathname, isMobile])

	const backOnMobile = () => {
		if (childPage) return navigate({ to: childPage.mobileTo })
		setSidebarOpen(true)
		navigate({ to: '/dashboard' })
	}

	const backOnDesktop = () => {
		if (!childPage) return
		if (childPage.to) navigate({ to: childPage.to })
		else window.history.back()
	}

	const { emoji: titleEmoji, text: titleText } = splitEmoji(dashboardTitle)
	// Fallback for pages that set no emoji of their own: use the nav entry's.
	const navEmoji = navigation
		.flatMap((section) => section.items)
		.map((item) => (pathname.startsWith(item.path) ? splitEmoji(item.title).emoji : null))
		.find(Boolean)
	const backLabel = childPage?.to ? `Back to ${childPage.label}` : 'Back'
	const showInlineTitle = !isMobile && !showBackBar && !isSelfTitled(pathname) && (pathname !== '/dashboard' || isAuthenticated)

	return (
		<div className="lg:flex lg:h-[calc(100vh-5rem)] lg:flex-col">
			{/* Phone header: back arrow, page title, and the page's emoji on the right. */}
			<header className="sticky top-[8.5rem] z-10 lg:hidden">
				<h1 className="relative flex items-center justify-center gap-2 bg-neutral-900 p-4 text-center font-heading text-secondary">
					{!showSidebar && (
						<button
							type="button"
							onClick={backOnMobile}
							aria-label="Back to sidebar"
							className="absolute left-2 top-1/2 z-20 flex size-12 -translate-y-1/2 cursor-pointer items-center justify-center text-secondary focus:outline-none sm:left-3 md:left-4"
						>
							<span className="i-back size-6" />
						</button>
					)}
					<span className="flex w-full min-w-0 items-center justify-center gap-2 truncate px-8 text-3xl sm:px-12 md:px-16">
						{showSidebar ? (
							'Dashboard'
						) : chatProfile ? (
							<UserCard pubkey={chatUserPubkey || ''} size="sm" className="[&>h2]:text-white" />
						) : (
							<>
								{titleEmoji && <span className="text-2xl">{titleEmoji}</span>}
								<span className="min-w-0 flex-1 truncate text-center">{titleText}</span>
							</>
						)}
					</span>
					{!showSidebar && !titleEmoji && navEmoji && (
						<span className="absolute right-2 top-1/2 z-20 flex size-12 -translate-y-1/2 select-none items-center justify-center text-2xl sm:right-3 md:right-4">
							{navEmoji}
						</span>
					)}
				</h1>
			</header>

			<header className="hidden lg:block">
				<h1 className="bg-neutral-900 px-4 py-2 font-heading text-secondary">Dashboard</h1>
			</header>

			<div className="lg:flex lg:min-h-0 lg:flex-1 lg:gap-6 lg:overflow-hidden lg:px-6 lg:pb-4 lg:pt-6">
				<div ref={panelsRef} className="lg:flex lg:w-full lg:gap-6">
					{showSidebar && (
						<aside className="w-full lg:max-h-full lg:w-80 lg:shrink-0 lg:overflow-y-auto lg:rounded lg:border lg:border-black lg:bg-white">
							{navigation.map((section) => (
								<section key={section.title} className="lg:mb-2">
									<h3 className="bg-neutral-800 px-4 py-2 font-heading text-white lg:mb-2">{section.title}</h3>
									<nav className="space-y-2 p-4 text-xl lg:p-0 lg:text-base">
										{section.items.map((item) => {
											const unseen = unseenFor[item.path] ?? 0
											return (
												<Link
													key={item.path}
													to={item.path}
													onClick={() => isMobile && setSidebarOpen(false)}
													data-status={matchRoute({ to: item.path, fuzzy: true }) ? 'active' : 'inactive'}
													className="relative flex items-center justify-between rounded border border-black bg-white p-4 font-bold transition-colors hover:text-pink-500 data-[status=active]:border-secondary data-[status=active]:bg-secondary data-[status=active]:text-white lg:rounded-none lg:border-0 lg:bg-transparent lg:px-6 lg:py-2"
												>
													{item.title}
													{unseen > 0 && (
														<span className="ml-2 inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-pink-500 px-2 text-xs font-bold text-white">
															{unseen > 99 ? '99+' : unseen}
														</span>
													)}
												</Link>
											)
										})}
									</nav>
								</section>
							))}
						</aside>
					)}

					{showPage && (
						<main
							className={cn(
								'flex w-full flex-col lg:max-h-full lg:max-w-[67rem] lg:flex-1 lg:overflow-hidden lg:rounded lg:border lg:border-black lg:bg-white',
								chatPubkey && isMobile && 'h-[calc(100vh-8.5rem)]',
							)}
						>
							{showBackBar && (
								<div className="sticky top-0 z-10 flex shrink-0 items-center border-b border-gray-200 bg-white p-4 lg:p-8 lg:pb-4">
									<button
										type="button"
										onClick={backOnDesktop}
										aria-label={childPage?.to ? backLabel : 'Go back'}
										className="flex cursor-pointer items-center gap-2 text-gray-600 transition-colors hover:text-gray-800"
									>
										<span className="i-back size-5" />
										<span className="text-sm font-medium">{backLabel}</span>
									</button>
									<h1 className="absolute left-1/2 flex -translate-x-1/2 items-center gap-2 text-[1.6rem] font-bold">
										{chatUserPubkey ? <UserCard pubkey={chatUserPubkey} size="md" /> : dashboardTitle}
									</h1>
									{dashboardHeaderAction && (
										<button
											type="button"
											onClick={dashboardHeaderAction.onClick}
											className="absolute right-4 top-1/2 -translate-y-1/2 rounded bg-pink-500 px-3 py-1 text-sm font-medium text-white transition-colors hover:bg-pink-600 lg:right-8"
										>
											{dashboardHeaderAction.label}
										</button>
									)}
								</div>
							)}

							<div className="min-h-0 flex-1 lg:overflow-y-auto">
								<div
									className={cn(
										'h-full',
										!chatPubkey && 'bg-white p-4 lg:bg-transparent lg:p-8',
										!chatPubkey && isSelfTitled(pathname) && 'p-0 lg:p-0',
									)}
								>
									{showInlineTitle && <h1 className="mb-4 text-[1.6rem] font-bold">{dashboardTitle}</h1>}
									{isAuthenticated ? <Outlet /> : <LoginPrompt />}
								</div>
								{/* Logged out, the page still mounts hidden so it can set the header title. */}
								{!isAuthenticated && (
									<div hidden>
										<Outlet />
									</div>
								)}
							</div>
						</main>
					)}
				</div>
			</div>
		</div>
	)
}
