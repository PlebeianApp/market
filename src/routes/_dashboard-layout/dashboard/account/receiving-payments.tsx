import { DashboardListItem } from '@/components/layout/DashboardListItem'
import { ProfileWalletCheck } from '@/components/ProfileWalletCheck'
import { DashboardPageHeader } from '@/components/layout/DashboardPageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Spinner } from '@/components/ui/spinner'
import { WalletSetupGuide } from '@/components/WalletSetupGuide'
import { PAYMENT_DETAILS_METHOD, type PaymentDetailsMethod } from '@/lib/constants'
import { useNDK } from '@/lib/stores/ndk'
import { isValidNip05 } from '@/lib/utils'
import { deriveAddresses, isExtendedPublicKey, paymentMethodLabels } from '@/lib/utils/paymentDetails'
import { getCollectionId, getCollectionTitle, useCollectionsByPubkey } from '@/queries/collections'
import {
	useDeletePaymentDetail,
	usePublishRichPaymentDetail,
	useRichUserPaymentDetails,
	useUpdatePaymentDetail,
	useWalletDetail,
	type PaymentScope,
	type RichPaymentDetail,
} from '@/queries/payment'
import { getProductId, getProductTitle, useProductsByPubkey } from '@/queries/products'
import { useDashboardTitle } from '@/routes/_dashboard-layout'
import { createFileRoute } from '@tanstack/react-router'
import { format } from 'date-fns'
import { GlobeIcon, PackageIcon, PlusIcon, StoreIcon, TrashIcon, ZapIcon } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'

interface ScopeSelectorProps {
	value: PaymentScope
	scopeId?: string | null
	scopeIds?: string[] // For multi-product selection
	userPubkey: string
	onChange: (scope: PaymentScope, scopeId: string | null, scopeName: string, scopeIds?: string[]) => void
}

function ScopeSelector({ value, scopeId, scopeIds, userPubkey, onChange }: ScopeSelectorProps) {
	const productsQuery = useProductsByPubkey(userPubkey, true) // Include hidden products for payment scope selection
	const collectionsQuery = useCollectionsByPubkey(userPubkey)
	const [selectedProducts, setSelectedProducts] = useState<string[]>(scopeIds || [])
	const [isProductSelectorOpen, setIsProductSelectorOpen] = useState(false)

	const handleScopeChange = (newValue: string) => {
		if (newValue === 'global') {
			setSelectedProducts([])
			onChange('global', null, 'Global', [])
		} else if (newValue === 'collection:') {
			// This triggers the collection selector mode
			setSelectedProducts([])
		} else if (newValue === 'product:') {
			// This triggers the multi-product selector mode
			setIsProductSelectorOpen(true)
		} else if (newValue.startsWith('collection:')) {
			const collectionId = newValue.replace('collection:', '')
			const collection = collectionsQuery.data?.find((c) => getCollectionId(c) === collectionId)
			if (collection) {
				setSelectedProducts([])
				onChange('collection', collectionId, getCollectionTitle(collection), [])
			}
		}
	}

	const handleProductToggle = (productId: string) => {
		setSelectedProducts((prev) => {
			const newSelection = prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId]

			// Update parent with the new selection
			if (newSelection.length > 0) {
				const productNames = newSelection
					.map((id) => {
						const product = productsQuery.data?.find((p) => getProductId(p) === id)
						return product ? getProductTitle(product) : null
					})
					.filter(Boolean)

				const scopeName = newSelection.length === 1 ? productNames[0]! : `${newSelection.length} Products`

				onChange('product', newSelection[0], scopeName, newSelection)
			}

			return newSelection
		})
	}

	const getCurrentValue = () => {
		if (value === 'global') return 'global'
		if (value === 'collection' && scopeId) return `collection:${scopeId}`
		if (value === 'product' && selectedProducts.length > 0) return 'product:'
		return 'global'
	}

	const getDisplayText = () => {
		if (value === 'global') return 'Global - All products'
		if (value === 'collection' && scopeId) {
			const collection = collectionsQuery.data?.find((c) => getCollectionId(c) === scopeId)
			return collection ? `Collection: ${getCollectionTitle(collection)}` : 'Collection'
		}
		if (value === 'product' && selectedProducts.length > 0) {
			if (selectedProducts.length === 1) {
				const product = productsQuery.data?.find((p) => getProductId(p) === selectedProducts[0])
				return product ? `Product: ${getProductTitle(product)}` : '1 Product'
			}
			return `${selectedProducts.length} Products selected`
		}
		return 'Select scope'
	}

	return (
		<div className="space-y-2">
			<Select value={getCurrentValue()} onValueChange={handleScopeChange}>
				<SelectTrigger>
					<SelectValue placeholder="Select scope">{getDisplayText()}</SelectValue>
				</SelectTrigger>
				<SelectContent>
					<SelectItem value="global">
						<div className="flex items-center gap-2">
							<GlobeIcon className="w-5 h-5" />
							Global (All Products)
						</div>
					</SelectItem>

					{collectionsQuery.data && collectionsQuery.data.length > 0 && (
						<>
							<div className="px-2 py-1 text-xs font-medium text-muted-foreground">Collections</div>
							{collectionsQuery.data.map((collection) => (
								<SelectItem key={getCollectionId(collection)} value={`collection:${getCollectionId(collection)}`}>
									<div className="flex items-center gap-2">
										<StoreIcon className="w-5 h-5" />
										<span className="truncate max-w-[200px]">{getCollectionTitle(collection)}</span>
									</div>
								</SelectItem>
							))}
						</>
					)}

					{productsQuery.data && productsQuery.data.length > 0 && (
						<>
							<div className="px-2 py-1 text-xs font-medium text-muted-foreground">Products</div>
							<SelectItem value="product:">
								<div className="flex items-center gap-2">
									<PackageIcon className="w-5 h-5" />
									Select Multiple Products...
								</div>
							</SelectItem>
						</>
					)}
				</SelectContent>
			</Select>

			{/* Multi-product selector popover */}
			{isProductSelectorOpen && productsQuery.data && productsQuery.data.length > 0 && (
				<Card className="p-4">
					<div className="flex items-center justify-between mb-3">
						<Label className="font-semibold">Select Products</Label>
						<Button variant="ghost" size="sm" onClick={() => setIsProductSelectorOpen(false)}>
							Done
						</Button>
					</div>
					<div className="space-y-2 max-h-60 overflow-y-auto">
						{productsQuery.data.map((product) => {
							const productId = getProductId(product)
							const isSelected = selectedProducts.includes(productId)
							return (
								<div key={productId} className="flex items-center gap-2">
									<Checkbox id={productId} checked={isSelected} onCheckedChange={() => handleProductToggle(productId)} />
									<Label htmlFor={productId} className="cursor-pointer flex-1">
										{getProductTitle(product)}
									</Label>
								</div>
							)
						})}
					</div>
				</Card>
			)}
		</div>
	)
}

export const Route = createFileRoute('/_dashboard-layout/dashboard/account/receiving-payments')({
	component: ReceivingPaymentsComponent,
})

type FormState = 'idle' | 'validating' | 'confirming' | 'submitting'
type OnChainConfirmationType = 'extended_public_key' | 'single_address'
const BUSY_LABEL: Partial<Record<FormState, string>> = { validating: 'Validating...', submitting: 'Saving...' }

interface PaymentDetailConfirmationProps {
	value: string
	type: OnChainConfirmationType
	onConfirm: () => void
	onCancel: () => void
}

function PaymentDetailConfirmationCard({ value, type, onConfirm, onCancel }: PaymentDetailConfirmationProps) {
	const numAddresses = 5

	return (
		<Card className="border-yellow-200 bg-yellow-50">
			<CardHeader>
				<CardTitle className="text-yellow-800">Confirm Payment Details</CardTitle>
				<CardDescription>
					{type === 'extended_public_key'
						? 'Extended Public Key detected. This will generate receiving addresses.'
						: 'Single Bitcoin address detected.'}
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-4">
				<div className="p-3 bg-white rounded border">
					<p className="text-sm font-mono break-all">{value}</p>
				</div>

				{type === 'extended_public_key' &&
					(() => {
						try {
							const derivedAddresses = deriveAddresses(value, numAddresses)

							if (!derivedAddresses || derivedAddresses.length === 0) {
								return (
									<div className="space-y-2">
										<Label className="text-sm font-medium text-red-700">Error:</Label>
										<div className="text-sm text-red-600 p-2 bg-red-50 rounded">
											Unable to derive addresses from this extended public key. Please check the format.
										</div>
									</div>
								)
							}

							return (
								<div className="space-y-2">
									<Label className="text-sm font-medium">Preview of derived addresses:</Label>
									<div className="space-y-1">
										{derivedAddresses.slice(0, numAddresses).map((address, index) => (
											<div key={index} className="text-xs font-mono p-2 bg-gray-50 rounded">
												{index}: {address}
											</div>
										))}
									</div>
								</div>
							)
						} catch (error) {
							console.error('Error previewing derived addresses:', error)
							return (
								<div className="space-y-2">
									<Label className="text-sm font-medium text-red-700">Error:</Label>
									<div className="text-sm text-red-600 p-2 bg-red-50 rounded">
										Invalid extended public key format. Please verify the key is correct.
									</div>
								</div>
							)
						}
					})()}
			</CardContent>
			<CardFooter className="flex justify-end gap-2">
				<Button variant="outline" onClick={onCancel}>
					Cancel
				</Button>
				<Button onClick={onConfirm}>Confirm</Button>
			</CardFooter>
		</Card>
	)
}

interface PaymentDetailFormProps {
	paymentDetail: RichPaymentDetail | null
	isOpen: boolean
	onOpenChange: (open: boolean) => void
	onSuccess?: () => void
}

function PaymentDetailForm({ paymentDetail, isOpen, onOpenChange, onSuccess }: PaymentDetailFormProps) {
	const { getUser } = useNDK()
	const [user, setUser] = useState<any>(null)
	const [formState, setFormState] = useState<FormState>('idle')
	const [validationMessage, setValidationMessage] = useState('')
	const [showConfirmation, setShowConfirmation] = useState(false)
	const [tempValidatedValue, setTempValidatedValue] = useState('')
	const [confirmationType, setConfirmationType] = useState<OnChainConfirmationType>('single_address')

	const publishMutation = usePublishRichPaymentDetail()
	const updateMutation = useUpdatePaymentDetail()
	const deleteMutation = useDeletePaymentDetail()

	const isEditing = !!paymentDetail

	const [editedPaymentDetail, setEditedPaymentDetail] = useState<RichPaymentDetail>(() => {
		if (paymentDetail) {
			return { ...paymentDetail }
		}
		return {
			id: '',
			dTag: '',
			userId: '',
			paymentMethod: PAYMENT_DETAILS_METHOD.LIGHTNING_NETWORK,
			paymentDetail: '',
			scope: 'global',
			scopeId: null,
			scopeName: 'Global',
			isDefault: false,
			createdAt: Date.now(),
		}
	})

	// Get user on mount
	useEffect(() => {
		getUser().then(setUser)
	}, [getUser])

	// Update userId when user changes
	useEffect(() => {
		if (user?.pubkey && !isEditing) {
			setEditedPaymentDetail((prev) => ({ ...prev, userId: user.pubkey }))
		}
	}, [user, isEditing])

	// Reset validation message when dialog closes
	useEffect(() => {
		if (!isOpen) {
			setValidationMessage('')
			setFormState('idle')
			setShowConfirmation(false)
		}
	}, [isOpen])

	// Get wallet detail for on-chain extended public keys
	const walletDetailQuery = useWalletDetail(user?.pubkey || '', paymentDetail?.id || '')

	const resetForm = useCallback(() => {
		setEditedPaymentDetail({
			id: '',
			dTag: '',
			userId: user?.pubkey || '',
			paymentMethod: PAYMENT_DETAILS_METHOD.LIGHTNING_NETWORK,
			paymentDetail: '',
			scope: 'global',
			scopeId: null,
			scopeName: 'Global',
			isDefault: false,
			createdAt: Date.now(),
		})
		setFormState('idle')
		setValidationMessage('')
		setShowConfirmation(false)
	}, [user])

	const validatePaymentDetails = async (value: string, method: PaymentDetailsMethod): Promise<boolean | 'needsConfirmation'> => {
		switch (method) {
			case PAYMENT_DETAILS_METHOD.LIGHTNING_NETWORK: {
				if (isValidNip05(value)) {
					// In a real implementation, you might validate the lightning address
					return true
				}
				return false
			}
			// case PAYMENT_DETAILS_METHOD.ON_CHAIN: {
			// 	if (isExtendedPublicKey(value)) {
			// 		setConfirmationType('extended_public_key')
			// 		const validation = validateExtendedPublicKey(value)
			// 		if (!validation.isValid) {
			// 			setValidationMessage(validation.error || 'Invalid extended public key')
			// 			return false
			// 		}
			// 		return 'needsConfirmation'
			// 	}
			// 	if (value.startsWith('bc1')) {
			// 		setConfirmationType('single_address')
			// 		return checkAddress(value) ? 'needsConfirmation' : false
			// 	}
			// 	return false
			// }
			default:
				return false
		}
	}

	const handleValidateAndConfirm = async (e?: React.FormEvent) => {
		if (e) e.preventDefault()

		if (!editedPaymentDetail.paymentDetail) {
			setValidationMessage('Please fill in the payment details')
			return
		}

		setFormState('validating')
		setValidationMessage('Validating...')

		try {
			const result = await validatePaymentDetails(editedPaymentDetail.paymentDetail, editedPaymentDetail.paymentMethod)

			if (result === 'needsConfirmation') {
				setFormState('confirming')
				setTempValidatedValue(editedPaymentDetail.paymentDetail)
				setShowConfirmation(true)
			} else if (result) {
				await handleSubmit()
			} else {
				setFormState('idle')
				setValidationMessage(`Invalid ${paymentMethodLabels[editedPaymentDetail.paymentMethod]}`)
			}
		} catch (error) {
			setFormState('idle')
			setValidationMessage('An error occurred during validation')
			console.error('Validation error:', error)
		}
	}

	const handleSubmit = async () => {
		setFormState('submitting')
		setValidationMessage('Saving...')

		try {
			const scopeIds = (editedPaymentDetail as any).scopeIds as string[] | undefined

			// Build coordinates array for multiple products
			let coordinates: string[] = []

			if (editedPaymentDetail.scope === 'collection' && editedPaymentDetail.scopeId && user?.pubkey) {
				coordinates = [`30405:${user.pubkey}:${editedPaymentDetail.scopeId}`]
			} else if (editedPaymentDetail.scope === 'product' && user?.pubkey) {
				// Handle multiple products
				if (scopeIds && scopeIds.length > 0) {
					coordinates = scopeIds.map((productId) => `30402:${user.pubkey}:${productId}`)
				} else if (editedPaymentDetail.scopeId) {
					// Single product
					coordinates = [`30402:${user.pubkey}:${editedPaymentDetail.scopeId}`]
				}
			}

			const payload = {
				paymentMethod: editedPaymentDetail.paymentMethod,
				paymentDetail: editedPaymentDetail.paymentDetail,
				coordinates: coordinates.length > 0 ? coordinates : undefined,
				scope: editedPaymentDetail.scope,
				scopeId: editedPaymentDetail.scopeId,
				scopeName: editedPaymentDetail.scopeName,
				isDefault: editedPaymentDetail.isDefault,
			}

			if (isEditing) {
				await updateMutation.mutateAsync({
					...payload,
					paymentDetailId: editedPaymentDetail.id,
				})
			} else {
				await publishMutation.mutateAsync(payload as any)
			}

			onOpenChange(false)
			if (!isEditing) resetForm()
			setValidationMessage('')
			onSuccess?.()
		} catch (error) {
			setValidationMessage('An error occurred while saving')
			console.error('Error saving payment method:', error)
		} finally {
			setFormState('idle')
		}
	}

	const handleConfirmation = () => {
		setShowConfirmation(false)
		handleSubmit()
	}

	const handleCancellation = () => {
		setShowConfirmation(false)
		setFormState('idle')
		setValidationMessage('Confirmation cancelled')
	}

	const handleDelete = () => {
		if (isEditing && editedPaymentDetail.dTag && user?.pubkey) {
			deleteMutation.mutate({
				dTag: editedPaymentDetail.dTag,
				userPubkey: user.pubkey,
			})
			onOpenChange(false)
		}
	}

	const PaymentMethodIcon = ({ method }: { method: PaymentDetailsMethod }) => {
		switch (method) {
			case PAYMENT_DETAILS_METHOD.LIGHTNING_NETWORK:
				return <ZapIcon className="w-5 h-5" />
			// case PAYMENT_DETAILS_METHOD.ON_CHAIN:
			// 	return <AnchorIcon className="w-5 h-5" />
			default:
				return null
		}
	}

	return (
		<section className="border-t pt-4">
			{showConfirmation ? (
				<PaymentDetailConfirmationCard
					value={tempValidatedValue}
					type={confirmationType}
					onConfirm={handleConfirmation}
					onCancel={handleCancellation}
				/>
			) : (
				<form onSubmit={handleValidateAndConfirm} className="space-y-4">
					<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
						<div className="space-y-2">
							<Label htmlFor="payment-method" className="font-medium">
								Payment Method
							</Label>
							<Select
								value={editedPaymentDetail.paymentMethod}
								onValueChange={(value: PaymentDetailsMethod) => setEditedPaymentDetail((prev) => ({ ...prev, paymentMethod: value }))}
							>
								<SelectTrigger data-testid="payment-method-selector">
									<SelectValue placeholder="Payment method" />
								</SelectTrigger>
								<SelectContent>
									{Object.values(PAYMENT_DETAILS_METHOD).map((method) => (
										<SelectItem key={method} value={method} data-testid={`payment-method-${method}`}>
											<div className="flex items-center gap-2">
												<PaymentMethodIcon method={method} />
												{paymentMethodLabels[method]}
											</div>
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</div>

						<div className="space-y-2">
							<Label htmlFor="scope" className="font-medium">
								Scope
							</Label>
							<ScopeSelector
								value={editedPaymentDetail.scope}
								scopeId={editedPaymentDetail.scopeId}
								scopeIds={(editedPaymentDetail as any).scopeIds}
								userPubkey={user?.pubkey || ''}
								onChange={(scope, scopeId, scopeName, scopeIds) => {
									setEditedPaymentDetail(
										(prev) =>
											({
												...prev,
												scope,
												scopeId,
												scopeName,
												scopeIds: scopeIds || [],
											}) as any,
									)
								}}
							/>
						</div>
					</div>

					<div className="space-y-2">
						<Label htmlFor="payment-details" className="font-medium">
							Payment details
						</Label>
						<Input
							id="payment-details"
							data-testid="payment-details-input"
							value={editedPaymentDetail.paymentDetail}
							onChange={(e) => setEditedPaymentDetail((prev) => ({ ...prev, paymentDetail: e.target.value }))}
							placeholder="Enter payment details e.g. plebeian@getalby.com"
							className="w-full"
						/>

						{walletDetailQuery.data &&
							paymentDetail?.paymentDetail &&
							isExtendedPublicKey(paymentDetail.paymentDetail) &&
							(() => {
								try {
									const derivedAddresses = deriveAddresses(paymentDetail.paymentDetail, 1, walletDetailQuery.data.valueNumeric)
									const currentAddress = derivedAddresses?.[0]

									if (!currentAddress) {
										return (
											<div className="bg-red-50 p-3 rounded-md space-y-2">
												<Label className="font-medium text-red-700">Error</Label>
												<small className="text-red-600">Unable to derive address from extended public key</small>
											</div>
										)
									}

									return (
										<div className="bg-gray-50 p-3 rounded-md space-y-2">
											<Label className="font-medium">Current address</Label>
											<div className="space-y-1">
												<small className="font-mono">
													Index: {walletDetailQuery.data.valueNumeric} - {currentAddress}
												</small>
												<small>Last updated: {format(walletDetailQuery.data.updatedAt, 'PPp')}</small>
											</div>
										</div>
									)
								} catch (error) {
									console.error('Error displaying current address:', error)
									return (
										<div className="bg-red-50 p-3 rounded-md space-y-2">
											<Label className="font-medium text-red-700">Error</Label>
											<small className="text-red-600">Invalid extended public key format</small>
										</div>
									)
								}
							})()}
					</div>

					{validationMessage && formState === 'idle' && <p className="text-red-500 text-sm">{validationMessage}</p>}

					{formState !== 'idle' && (
						<div className="flex items-center gap-2">
							<Spinner />
							<span className="text-sm">{formState === 'validating' ? 'Validating...' : 'Saving...'}</span>
						</div>
					)}

					<div className="space-y-4">
						<div className="flex items-center gap-2">
							<Checkbox
								id="default-payment"
								data-testid="default-payment-checkbox"
								checked={editedPaymentDetail.isDefault}
								onCheckedChange={(checked) => setEditedPaymentDetail((prev) => ({ ...prev, isDefault: !!checked }))}
							/>
							<Label htmlFor="default-payment" className="font-medium">
								Default
							</Label>
						</div>

						<div className="flex justify-end gap-2">
							<Button
								type="button"
								variant="outline"
								onClick={() => onOpenChange(false)}
								disabled={formState !== 'idle'}
								data-testid="cancel-payment-button"
							>
								Cancel
							</Button>

							{isEditing && (
								<Button
									type="button"
									variant="destructive"
									onClick={handleDelete}
									disabled={formState !== 'idle'}
									data-testid="delete-payment-button"
								>
									<TrashIcon className="w-4 h-4" />
								</Button>
							)}

							<Button type="submit" disabled={formState !== 'idle'} data-testid="save-payment-button">
								{formState === 'submitting' && <Spinner />}
								{BUSY_LABEL[formState] ?? (isEditing ? 'Update' : 'Save')}
							</Button>
						</div>
					</div>
				</form>
			)}
		</section>
	)
}

/** One saved payment detail: a summary row that opens into its edit form. */
type PaymentDetailListItemProps = Pick<PaymentDetailFormProps, 'isOpen' | 'onOpenChange' | 'onSuccess'> & {
	paymentDetail: RichPaymentDetail
}

function PaymentDetailListItem({ paymentDetail, isOpen, onOpenChange, onSuccess }: PaymentDetailListItemProps) {
	const remove = useDeletePaymentDetail()
	const { dTag, userId, paymentMethod, scopeName } = paymentDetail

	const deleteDetail = () => {
		if (!dTag) return
		remove.mutate(
			{ dTag, userPubkey: userId },
			{
				onSuccess: () => {
					onOpenChange(false)
					toast.success('Payment detail deleted successfully')
				},
				onError: (err) => toast.error(`Error deleting payment detail: ${err.message}`),
			},
		)
	}

	const methodIcon =
		paymentMethod === PAYMENT_DETAILS_METHOD.LIGHTNING_NETWORK ? (
			<ZapIcon className="size-5 text-muted-foreground" />
		) : (
			<GlobeIcon className="size-5 text-muted-foreground" />
		)

	return (
		<DashboardListItem
			isOpen={isOpen}
			onOpenChange={onOpenChange}
			icon={methodIcon}
			isDeleting={remove.isPending}
			triggerContent={
				<hgroup>
					<h3 className="font-semibold">{paymentMethodLabels[paymentMethod]}</h3>
					<p className="break-all text-sm text-muted-foreground">
						{paymentDetail.paymentDetail} - {scopeName}
					</p>
				</hgroup>
			}
			actions={
				<Button
					variant="ghost"
					size="icon"
					aria-label="Delete payment detail"
					disabled={remove.isPending}
					onClick={(e) => {
						e.stopPropagation()
						deleteDetail()
					}}
					className="size-8 text-destructive hover:bg-destructive/10"
				>
					{remove.isPending ? <Spinner className="size-4" /> : <TrashIcon className="size-4" />}
				</Button>
			}
		>
			<PaymentDetailForm {...{ paymentDetail, isOpen, onOpenChange, onSuccess }} />
		</DashboardListItem>
	)
}

const ADD_BUTTON = 'flex items-center gap-2 bg-neutral-800 text-white hover:bg-neutral-700'

function ReceivingPaymentsComponent() {
	useDashboardTitle('Receiving Payments')
	const { getUser } = useNDK()
	const [pubkey, setPubkey] = useState('')
	const [openId, setOpenId] = useState<string | null>(null)

	useEffect(() => {
		void getUser().then((user) => setPubkey(user?.pubkey ?? ''))
	}, [getUser])

	const details = useRichUserPaymentDetails(pubkey || undefined)
	const toggle = (id: string) => (open: boolean) => setOpenId(open ? id : null)
	const close = () => setOpenId(null)
	const startNew = () => setOpenId('new')

	if (details.isLoading) return <p className="p-4">Loading payment details...</p>
	if (details.isError) return <p className="p-4">Error loading payment details: {details.error.message}</p>

	const list = details.data ?? []
	const adding = openId === 'new'

	return (
		<div>
			<DashboardPageHeader title="Receiving Payments">
				{list.length > 0 && (
					<Button onClick={startNew} className={`${ADD_BUTTON} px-4 py-2 text-sm font-semibold`}>
						<PlusIcon className="size-5" />
						Add Payment Method
					</Button>
				)}
			</DashboardPageHeader>
			<section className="space-y-4 p-4 lg:p-6">
				<ProfileWalletCheck />
				{list.length === 0 && !adding ? (
					<>
						<WalletSetupGuide />
						<div className="flex justify-center pt-4">
							<Button onClick={startNew} size="lg" className={`${ADD_BUTTON} px-6 py-3`}>
								<PlusIcon className="size-5" />I Already Have a Wallet - Add Payment Method
							</Button>
						</div>
					</>
				) : (
					<>
						<Button
							onClick={startNew}
							className={`${ADD_BUTTON} w-full justify-center rounded-b-none py-3 text-base font-semibold lg:hidden`}
						>
							<PlusIcon className="size-5" />
							Add Payment Method
						</Button>
						{adding && (
							<Card className="mt-4 p-6">
								<h2 className="font-semibold">New payment method</h2>
								<p className="mb-4 text-sm text-muted-foreground">Configure a new way to receive payments</p>
								<PaymentDetailForm paymentDetail={null} isOpen onOpenChange={toggle('new')} onSuccess={close} />
							</Card>
						)}
						<div className="grid gap-4">
							{list.map((detail) => (
								<PaymentDetailListItem
									key={detail.id}
									paymentDetail={detail}
									isOpen={openId === detail.id}
									onOpenChange={toggle(detail.id)}
									onSuccess={close}
								/>
							))}
						</div>
					</>
				)}
			</section>
		</div>
	)
}
