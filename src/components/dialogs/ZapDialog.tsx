import { LightningPaymentProcessor, type LightningPaymentData, type PaymentResult } from '@/components/lightning/LightningPaymentProcessor'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { DEFAULT_ZAP_AMOUNTS } from '@/lib/constants'
import { useNDK } from '@/lib/stores/ndk'
import { nip60Actions, nip60Store } from '@/lib/stores/nip60'
import { fetchProfileByIdentifier } from '@/queries/profiles'
import { profileKeys, zapKeys } from '@/queries/queryKeyFactory'
import { NDKEvent, NDKUser } from '@nostr-dev-kit/ndk'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useStore } from '@tanstack/react-store'
import { Loader2, Zap } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { toast } from 'sonner'

interface ZapDialogProps {
	isOpen: boolean
	onOpenChange: (open: boolean) => void
	event: NDKEvent | NDKUser
	onZapComplete?: (zapEvent?: NDKEvent) => void
}

interface RecipientZapSupport {
	canReceiveZaps: boolean
	hasNip57: boolean
	hasNip61: boolean
}

const EMPTY_ZAP_SUPPORT: RecipientZapSupport = {
	canReceiveZaps: false,
	hasNip57: false,
	hasNip61: false,
}

/** Bold label over its control(s). */
function Field({ label, htmlFor, children }: { label: string; htmlFor?: string; children: React.ReactNode }) {
	return (
		<div className="space-y-2">
			<Label htmlFor={htmlFor} className="font-bold">
				{label}
			</Label>
			{children}
		</div>
	)
}

/** One line on which zap routes the recipient supports. */
function zapMethodsNote(support: { canReceiveZaps: boolean; hasNip57: boolean }, hasNwc: boolean) {
	if (!support.canReceiveZaps) return 'This user does not advertise zap methods.'
	if (!support.hasNip57) return 'Lightning zaps are unavailable for this user. Nutzap may still be available.'
	return `Lightning zap available — you can pay via NIP-60, ${hasNwc ? 'NWC, ' : ''}WebLN, or QR in the next step.`
}

/** amount: choose sats and message; pay: the Lightning invoice. */
type ZapStep = 'amount' | 'pay'

/** A profile already loaded on the user or the event's author, if any. */
function attachedProfile(target: ZapDialogProps['event']) {
	return (target instanceof NDKUser ? target.profile : target.author?.profile) ?? null
}

export function ZapDialog({ isOpen, onOpenChange, event, onZapComplete }: ZapDialogProps) {
	const [amount, setAmount] = useState<string>('21')
	const [zapMessage, setZapMessage] = useState<string>('Zap from Plebeian')
	const [isAnonymousZap, setIsAnonymousZap] = useState<boolean>(false)
	const [isSubmittingNutzap, setIsSubmittingNutzap] = useState<boolean>(false)
	const [step, setStep] = useState<ZapStep>('amount')
	const [paymentSessionId, setPaymentSessionId] = useState(0)
	const queryClient = useQueryClient()

	const { ndk, activeNwcWalletUri } = useNDK()
	const nip60State = useStore(nip60Store)

	// Extract recipient information
	const recipientPubkey = event instanceof NDKUser ? event.pubkey : event.pubkey

	// Fetch profile data if needed
	const { data: profileData, isLoading: isLoadingProfile } = useQuery({
		queryKey: profileKeys.details(recipientPubkey),
		queryFn: () => fetchProfileByIdentifier(recipientPubkey),
		enabled: isOpen, // Only fetch when dialog is open
	})

	// Fetch recipient zap methods (NIP-57/NIP-61)
	const { data: recipientZapSupport = EMPTY_ZAP_SUPPORT, isLoading: isLoadingZapSupport } = useQuery({
		queryKey: [...profileKeys.zapCapability(recipientPubkey), 'methods'],
		queryFn: async (): Promise<RecipientZapSupport> => {
			if (!ndk) return EMPTY_ZAP_SUPPORT

			const baseUser = event instanceof NDKUser ? event : event.author
			const userToZap = baseUser?.ndk ? baseUser : await ndk.fetchUser(recipientPubkey)
			if (!userToZap) return EMPTY_ZAP_SUPPORT

			const zapInfo = await userToZap.getZapInfo()
			return {
				canReceiveZaps: zapInfo.size > 0,
				hasNip57: zapInfo.has('nip57'),
				hasNip61: zapInfo.has('nip61'),
			}
		},
		enabled: isOpen && !!ndk,
	})

	const profile = attachedProfile(event) ?? profileData?.profile ?? null

	const recipientName = profile?.displayName || profile?.name || 'Unknown User'
	const lightningAddress = profile?.lud16 || profile?.lud06 || ''
	const hasNip60Wallet = nip60State.status === 'ready' && !!nip60State.wallet
	const effectiveZapMessage = isAnonymousZap ? '' : zapMessage

	const hasNwc = Boolean(activeNwcWalletUri)

	// Parse amount to number, handle empty/invalid values
	const numericAmount = parseInt(amount, 10)
	const isValidAmount = !isNaN(numericAmount) && numericAmount > 0
	const canProceedToPayment = isValidAmount && recipientZapSupport.hasNip57
	const canSendNutzap = isValidAmount && hasNip60Wallet && recipientZapSupport.hasNip61 && !isSubmittingNutzap

	// Create payment data for the processor
	const paymentData: LightningPaymentData = useMemo(
		() => ({
			invoiceId: `zap-${recipientPubkey}-${paymentSessionId}`,
			amount: isValidAmount ? numericAmount : 0,
			description: effectiveZapMessage,
			recipient: event,
			isZap: true,
			monitorZapReceipt: true,
		}),
		[numericAmount, effectiveZapMessage, event, isValidAmount, recipientPubkey, paymentSessionId],
	)

	const handleAmountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
		// Keep only digits so paste/input methods like "1,000" still work.
		const digitsOnly = e.target.value.replace(/\D/g, '')
		setAmount(digitsOnly)
	}

	const handleAmountButtonClick = (presetAmount: number) => {
		setAmount(presetAmount.toString())
	}

	const handlePaymentComplete = useCallback(
		(result: PaymentResult) => {
			console.log('Zap payment completed:', result)
			onZapComplete?.()
			toast.success('Zap successful! 🤙')

			// Invalidate zaps query
			const eventId = event instanceof NDKEvent ? event.id : undefined
			queryClient.invalidateQueries({
				queryKey: zapKeys.byProvider(event.pubkey, eventId),
			})

			setTimeout(() => {
				onOpenChange(false)
			}, 1500)
		},
		[onZapComplete, onOpenChange],
	)

	const handlePaymentFailed = useCallback((result: PaymentResult) => {
		console.error('Zap payment failed:', result)
		toast.error(`Zap failed: ${result.error}`)
	}, [])

	const handleSendNutzap = useCallback(async () => {
		if (!isValidAmount) {
			toast.error('Please enter a valid zap amount')
			return
		}
		if (!hasNip60Wallet) {
			toast.error('NIP-60 wallet is required for nutzaps')
			return
		}
		if (!recipientZapSupport.hasNip61) {
			toast.error('This user does not accept nutzaps')
			return
		}

		setIsSubmittingNutzap(true)
		try {
			const result = await nip60Actions.zapWithNutzap({
				target: event,
				amountSats: numericAmount,
				comment: effectiveZapMessage || undefined,
			})

			onZapComplete?.(result.event)
			toast.success('Nutzap sent! ⚡')
			setTimeout(() => onOpenChange(false), 800)
		} catch (error) {
			const errorMessage = error instanceof Error ? error.message : 'Failed to send nutzap'
			console.error('Nutzap failed:', error)
			toast.error(`Nutzap failed: ${errorMessage}`)
		} finally {
			setIsSubmittingNutzap(false)
		}
	}, [isValidAmount, hasNip60Wallet, recipientZapSupport.hasNip61, event, numericAmount, effectiveZapMessage, onZapComplete, onOpenChange])

	const resetState = () => {
		setAmount('21')
		setZapMessage('Zap from Plebeian')
		setIsAnonymousZap(false)
		setIsSubmittingNutzap(false)
		setStep('amount')
		setPaymentSessionId((id) => id + 1)
	}

	const handleDialogOpenChange = (open: boolean) => {
		if (!open) {
			resetState()
		}
		onOpenChange(open)
	}

	const handleContinueToPayment = () => {
		if (!isValidAmount) {
			toast.error('Please enter a valid zap amount')
			return
		}

		if (!recipientZapSupport.hasNip57) {
			toast.error('This user does not accept Lightning zaps')
			return
		}

		setPaymentSessionId((id) => id + 1)
		setStep('pay')
	}

	// Show loading state while profile/zap support is being fetched
	if (isOpen && (isLoadingProfile || isLoadingZapSupport)) {
		return (
			<Dialog open={isOpen} onOpenChange={handleDialogOpenChange}>
				<DialogContent className="max-w-[425px]">
					<DialogHeader>
						<DialogTitle>Loading Zap Information...</DialogTitle>
					</DialogHeader>
					<div className="flex justify-center items-center py-8">
						<Loader2 className="w-8 h-8 animate-spin" />
						<span className="ml-2">Fetching zap data...</span>
					</div>
					<DialogFooter>
						<DialogClose asChild>
							<Button type="button" variant="secondary">
								Cancel
							</Button>
						</DialogClose>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		)
	}

	return (
		<Dialog open={isOpen} onOpenChange={handleDialogOpenChange}>
			<DialogContent className="max-w-[425px]">
				<DialogHeader>
					<DialogTitle>
						Zap {recipientName} {lightningAddress && <small>({lightningAddress})</small>}
					</DialogTitle>
					<DialogDescription className="sr-only">Send a lightning zap to {recipientName}</DialogDescription>
				</DialogHeader>

				{step === 'amount' && (
					<div className="space-y-6 py-2">
						<Field label="Amount">
							<div className="grid grid-cols-3 gap-2">
								{DEFAULT_ZAP_AMOUNTS.map((preset) => (
									<Button
										key={preset.amount}
										variant={numericAmount === preset.amount ? 'default' : 'outline'}
										onClick={() => handleAmountButtonClick(preset.amount)}
									>
										{preset.displayText}
									</Button>
								))}
							</div>
						</Field>

						<Field label="Message" htmlFor="zapMessage">
							<Input id="zapMessage" value={zapMessage} onChange={(e) => setZapMessage(e.target.value)} />
						</Field>

						<Field label="Manual zap amount" htmlFor="zapAmount">
							<Input
								id="zapAmount"
								inputMode="numeric"
								pattern="[0-9]*"
								placeholder="Enter amount in sats"
								value={amount}
								onChange={handleAmountChange}
							/>
							{amount === '' ? (
								<p className="text-sm text-red-500">Amount is required</p>
							) : (
								!isValidAmount && <p className="text-sm text-red-500">Please enter a valid amount</p>
							)}
						</Field>

						<div className="flex items-center justify-between gap-4">
							<Label htmlFor="isAnonymousZap" className="font-bold">
								Anonymous zap
							</Label>
							<Switch id="isAnonymousZap" checked={isAnonymousZap} onCheckedChange={setIsAnonymousZap} />
						</div>

						<footer className="grid gap-2">
							{hasNip60Wallet && recipientZapSupport.hasNip61 && (
								<Button variant="secondary" onClick={handleSendNutzap} disabled={!canSendNutzap}>
									{isSubmittingNutzap ? <Loader2 className="size-4 animate-spin" /> : <Zap className="size-4" />}
									Zap with Nutzap (NIP-60)
								</Button>
							)}
							<Button onClick={handleContinueToPayment} disabled={!canProceedToPayment}>
								<Zap className="size-4" />
								Continue to payment
							</Button>
							<p className="text-xs text-muted-foreground">{zapMethodsNote(recipientZapSupport, hasNwc)}</p>
						</footer>
					</div>
				)}

				{step === 'pay' && (
					<>
						<p className="mb-4 text-center text-sm font-medium">
							Amount: <strong>{isValidAmount ? numericAmount : '0'} sats</strong>
							{effectiveZapMessage && (
								<span className="mt-1 block font-normal text-muted-foreground">Message: "{effectiveZapMessage}"</span>
							)}
						</p>

						{recipientZapSupport.hasNip57 ? (
							<div className="overflow-hidden">
								<LightningPaymentProcessor
									key={paymentSessionId}
									data={paymentData}
									onPaymentComplete={handlePaymentComplete}
									onPaymentFailed={handlePaymentFailed}
									showManualVerification={true}
								/>
							</div>
						) : (
							<div className="py-8 text-center text-muted-foreground">
								<p>Lightning zap method unavailable</p>
								<p className="text-sm">This user does not advertise a NIP-57 zap endpoint.</p>
							</div>
						)}
					</>
				)}
			</DialogContent>
		</Dialog>
	)
}
