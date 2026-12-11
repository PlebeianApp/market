import { CurrencyDropdown } from '@/components/CurrencyDropdown'
import { Pattern } from '@/components/pattern'
import { authActions, authStore } from '@/lib/stores/auth'
import { uiActions, uiStore } from '@/lib/stores/ui'
import { cn } from '@/lib/utils'
import { useConfigQuery } from '@/queries/config'
import { useAutoAnimate } from '@formkit/auto-animate/react'
import { Link, useMatchRoute } from '@tanstack/react-router'
import { useStore } from '@tanstack/react-store'
import { useEffect } from 'react'

const ITEM = 'rounded-lg px-6 py-3 text-center text-lg uppercase tracking-wider transition-colors hover:text-secondary'

/** Full-screen menu for small screens, opened from the header. */
export function MobileMenu() {
	const { mobileMenuOpen: open } = useStore(uiStore)
	const { isAuthenticated } = useStore(authStore)
	const { data: config } = useConfigQuery()
	const matchRoute = useMatchRoute()
	const [shell] = useAutoAnimate<HTMLDivElement>()
	const close = uiActions.closeMobileMenu

	// While open: Escape closes it and the page behind stops scrolling.
	useEffect(() => {
		if (!open) return
		const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
		document.addEventListener('keydown', onKey)
		document.body.style.overflow = 'hidden'
		return () => {
			document.removeEventListener('keydown', onKey)
			document.body.style.overflow = ''
		}
	}, [open, close])

	const links = [
		{ to: '/', label: 'Home' },
		{ to: '/products', label: 'Products' },
		{ to: '/community', label: 'Community' },
		config?.appSettings?.showNostrLink && { to: '/nostr', label: 'Nostr' },
		isAuthenticated && { to: '/dashboard', label: 'Dashboard' },
	].filter((link): link is { to: string; label: string } => Boolean(link))

	return (
		<div ref={shell}>
			{open && (
				<div className="fixed inset-x-0 top-16 bottom-0 z-40 bg-black/90" onClick={close}>
					<Pattern pattern="dots" className="opacity-30" />
					<nav
						className="relative z-10 mx-auto flex h-full w-full max-w-sm flex-col justify-center gap-4"
						onClick={(e) => e.stopPropagation()}
					>
						{links.map(({ to, label }) => (
							<Link
								key={to}
								to={to}
								onClick={close}
								className={cn(ITEM, matchRoute({ to, fuzzy: to !== '/' }) ? 'bg-black text-secondary' : 'text-white')}
							>
								{label}
							</Link>
						))}
						{isAuthenticated && (
							<button
								type="button"
								className={cn(ITEM, 'text-white')}
								onClick={() => {
									authActions.logout()
									close()
								}}
							>
								Log out
							</button>
						)}
						<div className="flex justify-center py-3">
							<CurrencyDropdown />
						</div>
					</nav>
				</div>
			)}
		</div>
	)
}
