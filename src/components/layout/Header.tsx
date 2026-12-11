import { AvatarUser } from '@/components/AvatarUser'
import { BugReportModal } from '@/components/BugReportModal'
import { CurrencyDropdown } from '@/components/CurrencyDropdown'
import { MobileMenu } from '@/components/layout/MobileMenu'
import { ProductSearch } from '@/components/ProductSearch'
import { TooltipButton } from '@/components/shared/TooltipButton'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Nip60Wallet } from '@/feature/wallet/components/Nip60Wallet'
import { useBreakpoint } from '@/hooks/useBreakpoint'
import { authActions, authStore } from '@/lib/stores/auth'
import { cartStore } from '@/lib/stores/cart'
import { notificationStore } from '@/lib/stores/notifications'
import { uiActions, uiStore } from '@/lib/stores/ui'
import { cn } from '@/lib/utils'
import { useConfigQuery } from '@/queries/config'
import { Link, useLocation, useNavigate } from '@tanstack/react-router'
import { useStore } from '@tanstack/react-store'
import { Loader2, LogOut, Menu, Wallet, X } from 'lucide-react'
import { forwardRef, useEffect, useState, type ComponentProps, type CSSProperties, type ReactNode } from 'react'

/** Pages whose banner runs up under the header, so the header starts see-through. */
function hasBannerUnderHeader(path: string) {
	return (
		path === '/' ||
		path === '/products' ||
		path === '/community' ||
		path.startsWith('/products/') ||
		path.startsWith('/profile/') ||
		path.startsWith('/collection/')
	)
}

/** Header shading for a see-through header: a soft fade at the top, then solid black by 160px. */
function shadingFor(scrollY: number): CSSProperties {
	if (scrollY < 80) return { background: 'linear-gradient(to bottom, rgba(0,0,0,0.75), rgba(0,0,0,0.5) 50%, transparent)' }
	return { background: `rgba(0, 0, 0, ${Math.min(1, (scrollY - 80) / 80)})` }
}

function useScrollY(enabled: boolean) {
	const [y, setY] = useState(0)
	useEffect(() => {
		if (!enabled) return
		const read = () => setY(window.scrollY)
		read()
		window.addEventListener('scroll', read, { passive: true })
		return () => window.removeEventListener('scroll', read)
	}, [enabled])
	return y
}

function CountBadge({ count }: { count: number }) {
	if (count <= 0) return null
	return (
		<span className="absolute -top-2 -right-2 flex h-5 w-5 items-center justify-center rounded-full bg-secondary text-xs font-bold text-black">
			{count > 99 ? '99+' : count}
		</span>
	)
}

type IconButtonProps = ComponentProps<typeof TooltipButton> & { active?: boolean; children: ReactNode }

/** Square outlined header button. `active` fills it in for the current section. */
const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(({ active, className, children, ...props }, ref) => (
	<TooltipButton
		ref={ref}
		className={cn('btn-border-highlight relative h-10 w-11 p-2 hover:[&>*]:text-secondary', active && 'btn-active', className)}
		{...props}
	>
		{children}
	</TooltipButton>
))

function CartButton() {
	const { cart } = useStore(cartStore)
	const items = Object.values(cart.products).reduce((sum, p) => sum + p.amount, 0)
	return (
		<IconButton tooltip="View cart" onClick={() => uiActions.openDrawer('cart')}>
			<span className="i-basket h-6 w-6" />
			<CountBadge count={items} />
		</IconButton>
	)
}

function ProfileButton({ pubkey, active }: { pubkey: string; active: boolean }) {
	const navigate = useNavigate()
	return (
		<IconButton
			tooltip="Go to profile"
			active={active}
			onClick={() => navigate({ to: '/profile/$profileId', params: { profileId: pubkey } })}
		>
			<AvatarUser pubkey={pubkey} className="mx-1 h-6 w-6" />
		</IconButton>
	)
}

function WalletButton() {
	return (
		<Popover>
			<PopoverTrigger asChild>
				<IconButton tooltip="Wallet" data-testid="wallet-button">
					<Wallet className="size-4" />
				</IconButton>
			</PopoverTrigger>
			<PopoverContent align="end" className="w-[calc(100vw-2rem)] rounded-lg bg-primary md:w-96">
				<Nip60Wallet />
			</PopoverContent>
		</Popover>
	)
}

export function BugReportButton({ className }: { className?: string }) {
	const [open, setOpen] = useState(false)
	return (
		<>
			<TooltipButton
				variant="outline"
				size="icon"
				tooltip="Report a bug"
				aria-label="Report a bug"
				onClick={() => setOpen(true)}
				className={cn(
					'fixed right-16 bottom-16 z-50 h-10 w-11 rounded-full bg-black px-4 py-2 text-white shadow-lg transition-colors hover:bg-black hover:text-secondary',
					className,
				)}
			>
				<span className="i-bug h-6 w-6" />
			</TooltipButton>
			<BugReportModal isOpen={open} onClose={() => setOpen(false)} onReopen={() => setOpen(true)} />
		</>
	)
}

const NAV_LINKS = [
	{ to: '/products', label: 'Products' },
	{ to: '/community', label: 'Community' },
] as const

export function Header() {
	const { data: config } = useConfigQuery()
	const { isAuthenticated, isAuthenticating, user } = useStore(authStore)
	const { mobileMenuOpen } = useStore(uiStore)
	const { unseenOrders, unseenMessages, unseenPurchases } = useStore(notificationStore)
	const { pathname } = useLocation()
	const breakpoint = useBreakpoint()
	const isMobile = breakpoint === 'sm' || breakpoint === 'md'

	const seeThrough = hasBannerUnderHeader(pathname) && !mobileMenuOpen
	const scrollY = useScrollY(seeThrough)
	const showDesktopTools = isAuthenticated && !isMobile
	const app = config?.appSettings

	return (
		<header
			className={cn('sticky top-0 z-50 px-4 text-white', seeThrough ? 'transition-colors duration-200 ease-out' : 'bg-black')}
			style={seeThrough ? shadingFor(scrollY) : undefined}
		>
			<div className="container flex h-full max-w-full items-center justify-between py-4">
				<nav className="inline-flex items-center">
					<Link to="/" data-testid="home-link">
						{app?.picture && <img src={app.picture} alt={app.displayName} className="w-16 px-2" />}
					</Link>
					<div className="mx-8 hidden gap-8 sm:flex">
						{NAV_LINKS.map((link) => (
							<Link key={link.to} to={link.to} className="hover:text-secondary" activeProps={{ className: 'text-secondary' }}>
								{link.label}
							</Link>
						))}
						{app?.showNostrLink && (
							<Link to="/nostr" className="hover:text-secondary" activeProps={{ className: 'text-secondary' }}>
								Nostr
							</Link>
						)}
					</div>
				</nav>

				<div className="flex items-center gap-2 lg:gap-4">
					<div className="hidden flex-1 lg:block">
						<ProductSearch />
					</div>
					<div className="flex gap-2">
						{isAuthenticated && (
							<BugReportButton className="!static !w-auto !rounded-lg !border-2 !border-transparent !bg-primary-border p-2 !shadow-none hover:!border-primary-border-hover hover:!bg-black" />
						)}
						{!isMobile && <CurrencyDropdown />}
						<CartButton />

						{showDesktopTools && (
							<Link to="/dashboard" data-testid="dashboard-link" className="relative">
								<IconButton tooltip="Dashboard" data-testid="dashboard-button" active={pathname.startsWith('/dashboard')}>
									<span className="i-dashboard h-6 w-6" />
								</IconButton>
								<CountBadge count={unseenOrders + unseenMessages + unseenPurchases} />
							</Link>
						)}
						{showDesktopTools && <WalletButton />}

						{isAuthenticating ? (
							<Button className="btn-border-highlight relative p-2" data-testid="auth-loading">
								<Loader2 className="h-4 w-4 animate-spin" />
							</Button>
						) : isAuthenticated && user?.pubkey ? (
							<ProfileButton pubkey={user.pubkey} active={pathname === `/profile/${user.pubkey}`} />
						) : (
							<IconButton tooltip="Log In" data-testid="login-button" onClick={() => uiActions.openDialog('login')}>
								<span className="i-account h-6 w-6" />
							</IconButton>
						)}

						{showDesktopTools && (
							<IconButton tooltip="Log Out" data-testid="logout-button" onClick={() => authActions.logout()}>
								<LogOut className="size-4" />
							</IconButton>
						)}

						{isMobile && (
							<Button
								className="btn-border-highlight relative p-2 hover:bg-secondary/20"
								onClick={() => uiActions.toggleMobileMenu()}
								data-testid="mobile-menu-button"
							>
								<span className="sr-only">{mobileMenuOpen ? 'Close menu' : 'Open menu'}</span>
								<Menu className={cn('transition-transform duration-300', mobileMenuOpen ? 'scale-0 rotate-90' : 'scale-100')} />
								<X className={cn('absolute transition-transform duration-300', mobileMenuOpen ? 'scale-100' : 'scale-0 -rotate-90')} />
							</Button>
						)}
					</div>
				</div>
			</div>
			<div className="flex-1 pb-4 lg:hidden">
				<ProductSearch />
			</div>
			<MobileMenu />
		</header>
	)
}
