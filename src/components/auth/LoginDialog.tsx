import { hasAcceptedTerms } from '@/components/dialogs/TermsConditionsDialog'
import { Pattern } from '@/components/pattern'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { NOSTR_AUTO_LOGIN, useAuth } from '@/lib/stores/auth'
import { uiActions } from '@/lib/stores/ui'
import { useState } from 'react'
import { BunkerConnect } from './BunkerConnect'
import { NostrConnectQR } from './NostrConnectQR'
import { PrivateKeyLogin } from './PrivateKeyLogin'

interface LoginDialogProps {
	open: boolean
	onOpenChange: (open: boolean) => void
}

const METHODS = [
	{ value: 'extension', label: 'Extension' },
	{ value: 'connect', label: 'N-Connect' },
	{ value: 'private-key', label: 'Private Key' },
] as const

const CONNECT_METHODS = [
	{ value: 'qr', label: 'QR Code' },
	{ value: 'bunker', label: 'Bunker URL' },
] as const

// Underlined tabs: thin primary rule, secondary when active; no shadcn shadow or indicator.
const METHOD_TAB =
	'flex-1 rounded-none border-x-0 border-t-0 border-b border-primary px-1 py-2 text-sm font-medium text-black shadow-none! after:hidden hover:text-secondary data-[state=active]:border-secondary data-[state=active]:text-secondary sm:px-2 sm:text-base'
const CONNECT_TAB =
	'flex-1 rounded-none px-4 py-2 text-xs font-medium data-[state=active]:bg-secondary data-[state=active]:text-white data-[state=inactive]:bg-gray-100 data-[state=inactive]:text-black'
const PANEL = 'w-full overflow-hidden'

/** Sign in with a browser extension, Nostr Connect (QR or bunker URL) or a private key. */
export function LoginDialog({ open, onOpenChange }: LoginDialogProps) {
	const { loginWithExtension } = useAuth()
	const [autoLogin, setAutoLogin] = useState(() => localStorage.getItem(NOSTR_AUTO_LOGIN) === 'true')
	const [extensionError, setExtensionError] = useState<string | null>(null)

	const done = () => {
		onOpenChange(false)
		if (!hasAcceptedTerms()) uiActions.openDialog('terms')
	}
	const logError = (message: string) => console.error(message)

	const connectExtension = async () => {
		setExtensionError(null)
		try {
			await loginWithExtension()
			done()
		} catch (error) {
			console.error(error)
			setExtensionError((error as Error)?.message || 'Failed to connect to extension')
		}
	}

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent
				data-testid="login-dialog"
				className="gap-0 overflow-hidden p-0 sm:max-w-[425px] [&>button:not([data-dialog-close])]:text-white [&>button:not([data-dialog-close])]:hover:text-gray-300"
			>
				<header className="relative bg-black px-4 py-6 text-white sm:px-6">
					<Pattern pattern="dots" className="opacity-80" />
					<div className="relative">
						<h2 className="mb-2 text-xl font-semibold">Login</h2>
						<p className="text-sm text-gray-300">Choose your preferred login method below.</p>
					</div>
				</header>

				<div className="px-4 pb-6 sm:px-6">
					<Tabs defaultValue="extension" className="w-full min-w-0">
						<TabsList className="flex h-auto w-full rounded-none bg-transparent p-0">
							{METHODS.map((m) => (
								<TabsTrigger key={m.value} value={m.value} data-testid={`${m.value}-tab`} className={METHOD_TAB}>
									{m.label}
								</TabsTrigger>
							))}
						</TabsList>

						<TabsContent value="extension" className={PANEL}>
							<div className="space-y-4 py-4">
								<p className="text-sm text-muted-foreground">Login using your Nostr browser extension (e.g., Alby, nos2x).</p>
								{extensionError && (
									<div role="alert" className="rounded border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
										<p className="font-medium">Login Failed</p>
										<p>{extensionError}</p>
									</div>
								)}
								<Button onClick={connectExtension} className="w-full" data-testid="connect-extension-button">
									Connect to Extension
								</Button>
							</div>
						</TabsContent>

						<TabsContent value="connect" className={PANEL}>
							<Tabs defaultValue="qr" className="w-full min-w-0">
								<TabsList className="flex h-auto w-full flex-wrap gap-px bg-transparent p-0">
									{CONNECT_METHODS.map((m) => (
										<TabsTrigger key={m.value} value={m.value} data-testid={`${m.value}-tab`} className={CONNECT_TAB}>
											{m.label}
										</TabsTrigger>
									))}
								</TabsList>
								<TabsContent value="qr" className={PANEL}>
									<NostrConnectQR onError={logError} onSuccess={done} />
								</TabsContent>
								<TabsContent value="bunker" className={PANEL}>
									<BunkerConnect onError={logError} onSuccess={done} />
								</TabsContent>
							</Tabs>
						</TabsContent>

						<TabsContent value="private-key" className={PANEL}>
							<PrivateKeyLogin onError={logError} onSuccess={done} />
						</TabsContent>
					</Tabs>

					<Label htmlFor="auto-login" className="flex items-center gap-2 text-sm text-muted-foreground">
						<Checkbox
							id="auto-login"
							data-testid="auto-login-checkbox"
							checked={autoLogin}
							onCheckedChange={(checked) => {
								setAutoLogin(checked === true)
								localStorage.setItem(NOSTR_AUTO_LOGIN, String(checked === true))
							}}
						/>
						Auto-login
					</Label>
				</div>
			</DialogContent>
		</Dialog>
	)
}
