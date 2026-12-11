import { DashboardListItem } from '@/components/layout/DashboardListItem'
import { Badge } from '@/components/ui/badge'
import { DashboardPageHeader } from '@/components/layout/DashboardPageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Spinner } from '@/components/ui/spinner'
import { Textarea } from '@/components/ui/textarea'
import { COUNTRIES_ISO, CURRENCIES, SHIPPING_TEMPLATES } from '@/lib/constants'
import { useNDK } from '@/lib/stores/ndk'
import { uiStore } from '@/lib/stores/ui'
import { cn } from '@/lib/utils'
import {
	useDeleteShippingOptionMutation,
	usePublishShippingOptionMutation,
	useUpdateShippingOptionMutation,
	type ShippingFormData,
} from '@/publish/shipping'
import {
	getShippingCarrier,
	getShippingCountry,
	getShippingDescription,
	getShippingDimensionLimits,
	getShippingDuration,
	getShippingId,
	getShippingLocation,
	getShippingPickupAddress,
	getShippingPrice,
	getShippingService,
	getShippingTitle,
	getShippingWeightLimits,
	useShippingOptionsByPubkey,
} from '@/queries/shipping'
import { useDashboardTitle } from '@/routes/_dashboard-layout'
import type { NDKEvent } from '@nostr-dev-kit/ndk'
import { createFileRoute } from '@tanstack/react-router'
import { AlertCircleIcon, ChevronDownIcon, DownloadIcon, PackageIcon, PlusIcon, TrashIcon, TruckIcon, XIcon } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { toast } from 'sonner'

const SERVICE_TYPES = [
	{ value: 'standard', label: 'Standard Shipping' },
	{ value: 'express', label: 'Express Shipping' },
	{ value: 'overnight', label: 'Overnight Shipping' },
	{ value: 'pickup', label: 'Local Pickup' },
	{ value: 'digital', label: 'Digital Delivery' },
] as const

const WEIGHT_UNITS = ['kg', 'lb', 'g', 'oz']
const DIMENSION_UNITS = ['cm', 'in', 'm', 'mm']
const DURATION_UNITS = [
	{ value: 'D', label: 'Days' },
	{ value: 'W', label: 'Weeks' },
	{ value: 'M', label: 'Months' },
] as const

type PickupAddress = NonNullable<ShippingFormData['pickupAddress']>
type Limits = NonNullable<ShippingFormData['weightLimits']>
type Bound = 'min' | 'max'
type ShippingService = ShippingFormData['service']
type ShippingDurationUnit = NonNullable<ShippingFormData['duration']>['unit']
type ErrorKey = 'title' | 'description' | 'price' | 'currency' | 'countries' | 'pickupStreet' | 'pickupCity'

const EMPTY_PICKUP: PickupAddress = { street: '', city: '', state: '', postalCode: '', country: '' }

const countryName = (iso3: string) => Object.values(COUNTRIES_ISO).find((c) => c.iso3 === iso3)?.name ?? iso3
const serviceLabel = (service: string) => SERVICE_TYPES.find((s) => s.value === service)?.label ?? service

/** The signed-in seller's pubkey. */
function useSellerPubkey(): string {
	const { getUser } = useNDK()
	const [pubkey, setPubkey] = useState('')
	useEffect(() => {
		void getUser().then((user) => setPubkey(user?.pubkey ?? ''))
	}, [getUser])
	return pubkey
}

/** Required-field check. Returns one message per missing or bad field. */
function validate(form: ShippingFormData, worldwide: boolean): Partial<Record<ErrorKey, string>> {
	const errors: Partial<Record<ErrorKey, string>> = {}
	if (!form.title.trim()) errors.title = 'Title is required'
	if (!form.description.trim()) errors.description = 'Description is required'
	// Digital delivery is always free.
	if (form.service !== 'digital') {
		if (!form.price.trim()) errors.price = 'Price is required'
		else if (isNaN(Number(form.price))) errors.price = 'Price must be a valid number'
		if (!form.currency.trim()) errors.currency = 'Currency is required'
	}
	if (form.service !== 'pickup' && form.service !== 'digital' && !worldwide && form.countries.length === 0)
		errors.countries = 'At least one country is required'
	if (form.service === 'pickup') {
		if (!form.pickupAddress?.street?.trim()) errors.pickupStreet = 'Street address is required for local pickup'
		if (!form.pickupAddress?.city?.trim()) errors.pickupCity = 'City is required for local pickup'
	}
	return errors
}

function blankForm(): ShippingFormData {
	return {
		title: '',
		description: '',
		price: '',
		currency: uiStore.state.selectedCurrency,
		countries: [],
		service: 'standard',
		pickupAddress: { ...EMPTY_PICKUP },
	}
}

/** Read a published shipping event back into the editable form shape. */
function formFromEvent(event: NDKEvent): ShippingFormData {
	const price = getShippingPrice(event)
	const duration = getShippingDuration(event)
	const weight = getShippingWeightLimits(event)
	const dimension = getShippingDimensionLimits(event)
	const pair = (tag?: string[]) => (tag ? { value: tag[1], unit: tag[2] } : undefined)
	return {
		title: getShippingTitle(event),
		description: getShippingDescription(event),
		price: price?.[1] || '',
		currency: price?.[2] || uiStore.state.selectedCurrency,
		countries: getShippingCountry(event)?.slice(1) || [],
		service: (getShippingService(event)?.[1] as ShippingService) || 'standard',
		carrier: getShippingCarrier(event)?.[1] || '',
		location: getShippingLocation(event)?.[1] || '',
		pickupAddress: getShippingPickupAddress(event) || { ...EMPTY_PICKUP },
		duration: duration ? { min: duration[1], max: duration[2], unit: duration[3] as ShippingDurationUnit } : undefined,
		weightLimits: { min: pair(weight.min), max: pair(weight.max) },
		dimensionLimits: { min: pair(dimension.min), max: pair(dimension.max) },
	}
}

/** Service a template implies, from its name. */
function templateService(name: string): ShippingService {
	const lower = name.toLowerCase()
	if (name === 'Local Pickup') return 'pickup'
	for (const service of ['digital', 'express', 'overnight'] as const) if (lower.includes(service)) return service
	return 'standard'
}

function ServiceIcon({ service }: { service: string }) {
	if (service === 'express' || service === 'overnight') return <TruckIcon className="w-5 h-5 text-orange-500" />
	if (service === 'pickup') return <PackageIcon className="w-5 h-5 text-blue-500" />
	if (service === 'digital') return <DownloadIcon className="w-5 h-5 text-purple-500" />
	return <TruckIcon className="w-5 h-5" />
}

function FieldError({ message }: { message?: string }) {
	if (!message) return null
	return (
		<div className="flex items-center gap-1 text-sm text-red-600">
			<AlertCircleIcon className="h-4 w-4" />
			{message}
		</div>
	)
}

function Field({ id, label, hint, children, small }: { id?: string; label: string; hint?: string; children: ReactNode; small?: boolean }) {
	return (
		<div className="space-y-2">
			<Label htmlFor={id} className={small ? 'text-sm font-medium' : 'font-medium'}>
				{label}
			</Label>
			{hint && <p className="text-sm text-muted-foreground">{hint}</p>}
			{children}
		</div>
	)
}

function UnitSelect({ value, units, onChange }: { value: string; units: readonly string[]; onChange: (unit: string) => void }) {
	return (
		<Select value={value} onValueChange={onChange}>
			<SelectTrigger className="w-20">
				<SelectValue />
			</SelectTrigger>
			<SelectContent>
				{units.map((unit) => (
					<SelectItem key={unit} value={unit}>
						{unit}
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	)
}

/** A min/max pair of value + unit inputs (weight or dimension limits). */
function LimitRows({
	limits,
	units,
	numeric,
	placeholders,
	onChange,
}: {
	limits?: Limits
	units: readonly string[]
	numeric?: boolean
	placeholders: Record<Bound, string>
	onChange: (bound: Bound, next: { value: string; unit: string }) => void
}) {
	return (
		<div className="space-y-4">
			{(['min', 'max'] as const).map((bound) => {
				const current = limits?.[bound]
				const unit = current?.unit || units[0]
				return (
					<div key={bound} className="flex gap-2 items-center">
						<Input
							{...(numeric ? { type: 'number', step: '0.1', min: '0' } : {})}
							value={current?.value || ''}
							onChange={(e) => onChange(bound, { value: e.target.value, unit })}
							placeholder={placeholders[bound]}
							className="flex-1"
						/>
						<UnitSelect
							value={unit}
							units={units}
							onChange={(next) => onChange(bound, { value: current?.value || (numeric ? '0' : ''), unit: next })}
						/>
					</div>
				)
			})}
		</div>
	)
}

interface ShippingOptionFormProps {
	shippingOption: NDKEvent | null
	isOpen: boolean
	onOpenChange: (open: boolean) => void
	onSuccess?: () => void
}

function ShippingOptionForm({ shippingOption, isOpen, onOpenChange, onSuccess }: ShippingOptionFormProps) {
	const isEditing = !!shippingOption
	const [form, setForm] = useState<ShippingFormData>(() => (shippingOption ? formFromEvent(shippingOption) : blankForm()))
	const [errors, setErrors] = useState<Partial<Record<ErrorKey, string>>>({})
	// An event with no country entries ships worldwide.
	const [worldwide, setWorldwide] = useState(() => !!shippingOption && (getShippingCountry(shippingOption)?.length ?? 0) <= 1)
	const [submitting, setSubmitting] = useState(false)
	const [extrasOpen, setExtrasOpen] = useState(false)

	const publish = usePublishShippingOptionMutation()
	const update = useUpdateShippingOptionMutation()
	const remove = useDeleteShippingOptionMutation()

	const patch = (next: Partial<ShippingFormData>, clear?: ErrorKey) => {
		setForm((prev) => ({ ...prev, ...next }))
		if (clear && errors[clear]) setErrors((prev) => ({ ...prev, [clear]: '' }))
	}

	const patchPickup = (key: keyof PickupAddress, value: string, clear?: ErrorKey) =>
		setForm((prev) => {
			const pickupAddress = { ...(prev.pickupAddress || EMPTY_PICKUP), [key]: value }
			// For pickup, the pickup country is the only country served.
			const countries =
				key === 'country' && prev.service === 'pickup' && value && !prev.countries.includes(value) ? [value] : prev.countries
			if (clear && errors[clear]) setErrors((e) => ({ ...e, [clear]: '' }))
			return { ...prev, pickupAddress, countries }
		})

	const patchLimit = (field: 'weightLimits' | 'dimensionLimits', bound: Bound, next: { value: string; unit: string }) =>
		setForm((prev) => ({ ...prev, [field]: { ...prev[field], [bound]: next } }))

	const patchDuration = (next: Partial<NonNullable<ShippingFormData['duration']>>) =>
		setForm((prev) => ({
			...prev,
			duration: { min: prev.duration?.min || '1', max: prev.duration?.max || '1', unit: prev.duration?.unit || 'D', ...next },
		}))

	const changeService = (service: ShippingService) =>
		setForm((prev) => {
			if (service === 'digital') {
				setWorldwide(true)
				return { ...prev, service, price: '0', countries: [] }
			}
			if (service === 'pickup') {
				const home = prev.pickupAddress?.country
				const countries = home && !prev.countries.includes(home) ? [home] : prev.countries.length ? prev.countries : ['USA']
				return { ...prev, service, price: '0', countries }
			}
			return { ...prev, service }
		})

	const applyTemplate = (name: string) => {
		const template = SHIPPING_TEMPLATES.find((t) => t.name === name)
		if (!template) return
		setWorldwide(template.countries === null)
		patch({ title: template.name, price: template.cost, countries: template.countries || [], service: templateService(template.name) })
	}

	const toggleWorldwide = (checked: boolean) => {
		setWorldwide(checked)
		if (checked) patch({ countries: [] }, 'countries')
	}

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault()
		const found = validate(form, worldwide)
		setErrors(found)
		if (Object.keys(found).length) {
			toast.error('Please fill in all required fields')
			return
		}
		setSubmitting(true)
		try {
			if (isEditing) {
				const shippingDTag = getShippingId(shippingOption)
				if (!shippingDTag) throw new Error('Shipping ID not found')
				await update.mutateAsync({ shippingDTag, formData: form })
				toast.success('Shipping option updated successfully')
			} else {
				await publish.mutateAsync(form)
				toast.success('Shipping option created successfully')
				setForm(blankForm())
				setErrors({})
				setWorldwide(false)
			}
			onOpenChange(false)
			onSuccess?.()
		} catch {
			toast.error('Failed to save shipping option')
		} finally {
			setSubmitting(false)
		}
	}

	const handleDelete = async () => {
		const shippingDTag = shippingOption && getShippingId(shippingOption)
		if (!shippingDTag) {
			toast.error('Shipping ID not found')
			return
		}
		try {
			await remove.mutateAsync(shippingDTag)
			// No onSuccess here: a refetch could pull the option back from a relay
			// that has not seen the deletion yet. The optimistic update covers the UI.
			onOpenChange(false)
		} catch {
			toast.error('Failed to delete shipping option')
		}
	}

	// Price, places and service: one dotted line on desktop, stacked on phones.
	const facts = [`${form.price} ${form.currency}`, form.countries.map(countryName).join(', '), serviceLabel(form.service)]
	const trigger = isEditing ? (
		<div className="min-w-0 flex-1">
			<p className="truncate font-medium">{form.title}</p>
			<ul className="flex flex-col gap-1 text-sm text-muted-foreground md:flex-row md:gap-0 md:[&>li+li]:before:content-['_•_'] md:[&>li+li]:before:whitespace-pre">
				{facts.map((fact, i) => (
					<li key={i} className="truncate">
						{fact}
					</li>
				))}
			</ul>
		</div>
	) : (
		<span className="inline-flex items-center gap-2">
			<PlusIcon className="size-6" />
			Add new shipping option
		</span>
	)

	const pickup = form.pickupAddress || EMPTY_PICKUP
	const showsCountries = form.service !== 'pickup' && form.service !== 'digital'

	return (
		<DashboardListItem
			isOpen={isOpen}
			onOpenChange={onOpenChange}
			triggerContent={trigger}
			icon={<ServiceIcon service={form.service} />}
			data-testid={isEditing ? `shipping-option-item-${getShippingId(shippingOption)}` : 'add-shipping-option-button'}
			className="w-full max-w-full overflow-hidden"
		>
			<div className="border-t p-4">
				<form onSubmit={handleSubmit} className="w-full space-y-6">
					<section className="space-y-4">
						<SectionHeading>Start from a template</SectionHeading>
						<Field label="Templates">
							<Select onValueChange={applyTemplate}>
								<SelectTrigger data-testid="shipping-template-select">
									<SelectValue placeholder="Optional: pick a template to prefill the form" />
								</SelectTrigger>
								<SelectContent>
									{SHIPPING_TEMPLATES.map((t) => (
										<SelectItem key={t.name} value={t.name} data-testid={`template-${t.name.toLowerCase().replace(/\s+/g, '-')}`}>
											{t.name} {t.countries ? `(${t.countries.length} countries)` : '(Worldwide)'}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</Field>

						<SectionHeading className="pt-4">Details</SectionHeading>

						<Field id="title" label="Title *">
							<Input
								id="title"
								data-testid="shipping-title-input"
								value={form.title}
								onChange={(e) => patch({ title: e.target.value }, 'title')}
								placeholder="e.g., Standard Shipping to US"
								className={errors.title ? 'border-red-500' : ''}
							/>
							<FieldError message={errors.title} />
						</Field>

						<Field id="service" label="Service Type *">
							<Select value={form.service} onValueChange={(v) => changeService(v as ShippingService)}>
								<SelectTrigger data-testid="shipping-service-select">
									<SelectValue placeholder="Select service type" />
								</SelectTrigger>
								<SelectContent>
									{SERVICE_TYPES.map((s) => (
										<SelectItem key={s.value} value={s.value} data-testid={`service-${s.value}`}>
											<div className="flex items-center gap-2">
												<ServiceIcon service={s.value} />
												{s.label}
											</div>
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</Field>

						{/* Digital delivery is always free, so it has no price. */}
						{form.service !== 'digital' && (
							<Field id="price" label="Base Cost *" hint="Can be adjusted per product">
								<div className="flex gap-2">
									<Input
										id="price"
										data-testid="shipping-price-input"
										type="number"
										step="0.01"
										min="0"
										value={form.price}
										onChange={(e) => patch({ price: e.target.value }, 'price')}
										placeholder="0.00"
										className={`flex-1 ${errors.price ? 'border-red-500' : ''}`}
									/>
									<Select value={form.currency} onValueChange={(currency) => patch({ currency }, 'currency')}>
										<SelectTrigger className={`w-20 ${errors.currency ? 'border-red-500' : ''}`} data-testid="shipping-currency-select">
											<SelectValue>{form.currency}</SelectValue>
										</SelectTrigger>
										<SelectContent>
											{CURRENCIES.map((c) => (
												<SelectItem key={c} value={c}>
													{c}
												</SelectItem>
											))}
										</SelectContent>
									</Select>
								</div>
								<FieldError message={errors.price || errors.currency} />
							</Field>
						)}

						{showsCountries && (
							<Field id="countries" label="Countries *">
								<div className="flex items-center space-x-2">
									<Checkbox
										id="worldwide"
										checked={worldwide}
										onCheckedChange={(c) => toggleWorldwide(c === true)}
										data-testid="worldwide-checkbox"
									/>
									<Label htmlFor="worldwide" className="text-sm font-normal cursor-pointer">
										Ship worldwide (no country restrictions)
									</Label>
								</div>
								<Select
									key={form.countries.length}
									disabled={worldwide}
									onValueChange={(iso3) => !form.countries.includes(iso3) && patch({ countries: [...form.countries, iso3] })}
								>
									<SelectTrigger data-testid="shipping-country-select" disabled={worldwide}>
										<SelectValue placeholder={worldwide ? 'Worldwide - all countries' : 'Select countries'} />
									</SelectTrigger>
									<SelectContent>
										{ALL_COUNTRIES.filter((c) => !form.countries.includes(c.iso3)).map((c) => (
											<SelectItem key={c.iso3} value={c.iso3} data-testid={`country-${c.iso3.toLowerCase()}`}>
												{c.name}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
								<div className="flex flex-wrap gap-2 min-h-[40px] p-2 border rounded-md">
									{worldwide ? (
										<span className="text-muted-foreground text-sm">Worldwide shipping - all countries included</span>
									) : form.countries.length === 0 ? (
										<span className="text-muted-foreground text-sm">No countries selected</span>
									) : (
										form.countries.map((iso3) => (
											<Badge
												key={iso3}
												variant="secondary"
												className="flex items-center gap-1 bg-black text-white [&>svg]:pointer-events-auto"
											>
												{countryName(iso3)}
												<button
													type="button"
													aria-label={`Remove ${countryName(iso3)}`}
													className="ml-1 hover:bg-white/20 rounded-full p-0.5"
													onClick={(e) => {
														e.stopPropagation()
														patch({ countries: form.countries.filter((c) => c !== iso3) })
													}}
												>
													<XIcon className="w-3 h-3" />
												</button>
											</Badge>
										))
									)}
								</div>
							</Field>
						)}

						<Field id="description" label="Description *">
							<Textarea
								id="description"
								data-testid="shipping-description-input"
								value={form.description}
								onChange={(e) => patch({ description: e.target.value }, 'description')}
								placeholder="Describe your shipping option..."
								rows={3}
								className={errors.description ? 'border-red-500' : ''}
							/>
							<FieldError message={errors.description} />
						</Field>

						{form.service === 'pickup' && (
							<div className="space-y-4">
								<Label className="font-medium text-base">Pickup Address *</Label>
								<Field id="pickup-street" label="Street Address *" small>
									<Input
										id="pickup-street"
										data-testid="pickup-street-input"
										value={pickup.street}
										onChange={(e) => patchPickup('street', e.target.value, 'pickupStreet')}
										placeholder="123 Main Street"
										className={errors.pickupStreet ? 'border-red-500' : ''}
									/>
									<FieldError message={errors.pickupStreet} />
								</Field>
								<div className="grid grid-cols-2 gap-4">
									<Field id="pickup-city" label="City *" small>
										<Input
											id="pickup-city"
											data-testid="pickup-city-input"
											value={pickup.city}
											onChange={(e) => patchPickup('city', e.target.value, 'pickupCity')}
											placeholder="New York"
											className={errors.pickupCity ? 'border-red-500' : ''}
										/>
										<FieldError message={errors.pickupCity} />
									</Field>
									<Field id="pickup-state" label="State/Province" small>
										<Input
											id="pickup-state"
											data-testid="pickup-state-input"
											value={pickup.state}
											onChange={(e) => patchPickup('state', e.target.value)}
											placeholder="NY"
										/>
									</Field>
									<Field id="pickup-postal-code" label="Postal Code" small>
										<Input
											id="pickup-postal-code"
											data-testid="pickup-postal-code-input"
											value={pickup.postalCode}
											onChange={(e) => patchPickup('postalCode', e.target.value)}
											placeholder="10001"
										/>
									</Field>
									<Field id="pickup-country" label="Country" small>
										<Input
											id="pickup-country"
											data-testid="pickup-country-input"
											value={pickup.country}
											onChange={(e) => patchPickup('country', e.target.value)}
											placeholder="United States"
										/>
									</Field>
								</div>
							</div>
						)}
					</section>

					<Collapsible open={extrasOpen} onOpenChange={setExtrasOpen}>
						<CollapsibleTrigger className="group flex w-full items-center justify-between text-left">
							<SectionHeading>More details (optional)</SectionHeading>
							<ChevronDownIcon className="size-4 transition-transform group-data-[state=open]:rotate-180" />
						</CollapsibleTrigger>
						<CollapsibleContent className="space-y-4 pt-4">
							{(
								[
									['carrier', 'Carrier', 'e.g., FedEx, UPS, DHL'],
									['location', 'Location', 'e.g., 123 Main St, Downtown, FL'],
									['region', 'Region', 'e.g., US-FL (ISO 3166-2 format)'],
									['geohash', 'Geohash', 'e.g., dhwm9c4ws (precise location hash)'],
								] as const
							).map(([key, label, placeholder]) => (
								<Field key={key} id={key} label={label}>
									<Input id={key} value={form[key] || ''} onChange={(e) => patch({ [key]: e.target.value })} placeholder={placeholder} />
								</Field>
							))}

							<Field label="Delivery Duration">
								<div className="grid gap-2">
									<Select
										value={form.duration?.unit || 'D'}
										onValueChange={(unit) => patchDuration({ unit: unit as ShippingDurationUnit })}
									>
										<SelectTrigger aria-label="Duration unit">
											<SelectValue />
										</SelectTrigger>
										<SelectContent>
											{DURATION_UNITS.map(({ value, label }) => (
												<SelectItem key={value} value={value}>
													{label}
												</SelectItem>
											))}
										</SelectContent>
									</Select>
									{/* Typing a minimum also fills an empty maximum. */}
									<Input
										type="number"
										min="1"
										placeholder="Min"
										value={form.duration?.min || ''}
										onChange={(e) => patchDuration({ min: e.target.value, max: form.duration?.max || e.target.value })}
									/>
									<Input
										type="number"
										min="1"
										placeholder="Max"
										value={form.duration?.max || ''}
										onChange={(e) => patchDuration({ max: e.target.value })}
									/>
								</div>
							</Field>

							<Field label="Weight Limits">
								<LimitRows
									limits={form.weightLimits}
									units={WEIGHT_UNITS}
									numeric
									placeholders={{ min: 'Min e.g. 0.0', max: 'Max e.g. 0.0' }}
									onChange={(bound, next) => patchLimit('weightLimits', bound, next)}
								/>
							</Field>

							<Field label="Dimension Limits (LxWxH)">
								<LimitRows
									limits={form.dimensionLimits}
									units={DIMENSION_UNITS}
									placeholders={{ min: 'Min e.g. 10x10x10', max: 'Max e.g. 100x100x100' }}
									onChange={(bound, next) => patchLimit('dimensionLimits', bound, next)}
								/>
							</Field>
						</CollapsibleContent>
					</Collapsible>

					<footer className="flex justify-end gap-2 pt-4">
						<Button type="button" variant="outline" disabled={submitting} onClick={() => onOpenChange(false)}>
							Cancel
						</Button>
						{isEditing && (
							<Button type="button" variant="destructive" aria-label="Delete shipping option" onClick={handleDelete} disabled={submitting}>
								<TrashIcon className="w-4 h-4" />
							</Button>
						)}
						<Button type="submit" disabled={submitting} data-testid="shipping-submit-button">
							{submitting && <Spinner />}
							{isEditing ? 'Update Shipping' : 'Publish Shipping'}
						</Button>
					</footer>
				</form>
			</div>
		</DashboardListItem>
	)
}

export const Route = createFileRoute('/_dashboard-layout/dashboard/products/shipping-options')({
	component: ShippingOptionsComponent,
})

function ShippingOptionsComponent() {
	useDashboardTitle('Shipping Options')
	const pubkey = useSellerPubkey()
	const [openId, setOpenId] = useState<string | null>(null)
	const [serviceFilter, setServiceFilter] = useState('all')
	const query = useShippingOptionsByPubkey(pubkey)

	const options = (query.data ?? []).filter((o) => serviceFilter === 'all' || getShippingService(o)?.[1] === serviceFilter)
	const toggle = (id: string) => (open: boolean) => setOpenId(open ? id : null)
	const refetch = () => query.refetch()

	const toolbarProps = { serviceFilter, onFilter: setServiceFilter, onAdd: () => setOpenId('new') }

	return (
		<>
			<Toolbar {...toolbarProps} />
			<section className="space-y-6 p-4 lg:p-6">
				<Toolbar {...toolbarProps} compact />
				{openId === 'new' && <ShippingOptionForm shippingOption={null} isOpen onOpenChange={toggle('new')} onSuccess={refetch} />}
				<div className="grid gap-4">
					{options.map((option) => {
						const id = getShippingId(option)
						return id ? (
							<ShippingOptionForm
								key={option.id}
								shippingOption={option}
								isOpen={openId === id}
								onOpenChange={toggle(id)}
								onSuccess={refetch}
							/>
						) : null
					})}
					{query.isLoading && (
						<div className="flex items-center justify-center gap-2 p-8">
							<Spinner />
							Loading shipping options...
						</div>
					)}
					{!query.isLoading && options.length === 0 && (
						<Card>
							<CardContent className="flex flex-col items-center justify-center gap-4 py-10 text-center text-muted-foreground">
								<TruckIcon className="size-16" />
								{serviceFilter === 'all'
									? 'No shipping options configured yet. Add a shipping option to start offering delivery to your customers.'
									: `No ${serviceLabel(serviceFilter).toLowerCase()} shipping options found.`}
							</CardContent>
						</Card>
					)}
				</div>
			</section>
		</>
	)
}

function SectionHeading({ children, className }: { children: ReactNode; className?: string }) {
	return <h3 className={cn('text-lg font-semibold', className)}>{children}</h3>
}

const ALL_COUNTRIES = Object.values(COUNTRIES_ISO)

type ToolbarProps = { serviceFilter: string; onFilter: (value: string) => void; onAdd: () => void; compact?: boolean }

/** Filter and add button. Desktop shows a sticky bar with the page title; phones get a stacked block. */
function Toolbar({ serviceFilter, onFilter, onAdd, compact }: ToolbarProps) {
	const filter = (
		<Select value={serviceFilter} onValueChange={onFilter}>
			<SelectTrigger id={compact ? undefined : 'service-filter'} className={compact ? 'w-full' : 'w-[180px]'}>
				<SelectValue placeholder={compact ? 'Filter by service type' : 'All services'} />
			</SelectTrigger>
			<SelectContent>
				<SelectItem value="all">All services</SelectItem>
				{SERVICE_TYPES.map(({ value, label }) => (
					<SelectItem key={value} value={value}>
						{label}
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	)
	const add = (
		<Button
			onClick={onAdd}
			className={cn(
				'flex items-center gap-2 bg-neutral-800 font-semibold text-white hover:bg-neutral-700',
				compact ? 'w-full justify-center rounded-b-none border-b border-neutral-600 py-3 text-base' : 'px-4 py-2 text-sm',
			)}
		>
			<PlusIcon className="size-5" />
			Add Shipping Option
		</Button>
	)

	if (compact)
		return (
			<div className="space-y-4 lg:hidden">
				<p className="text-muted-foreground">Manage your shipping options for customers</p>
				{filter}
				{add}
			</div>
		)

	return (
		<DashboardPageHeader title="Shipping Options">
			<div className="flex items-center gap-4">
				<Label htmlFor="service-filter" className="text-sm font-medium">
					Filter:
				</Label>
				{filter}
				{add}
			</div>
		</DashboardPageHeader>
	)
}
