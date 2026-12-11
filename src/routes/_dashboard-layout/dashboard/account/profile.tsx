import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { DashboardPageHeader } from '@/components/layout/DashboardPageHeader'
import { useStore } from '@tanstack/react-store'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { ImageUploader } from '@/components/ui/image-uploader/ImageUploader'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { authStore } from '@/lib/stores/auth'
import { useUpdateProfileMutation } from '@/publish/profiles'
import { profileByIdentifierQueryOptions } from '@/queries/profiles'
import { useDashboardTitle } from '@/routes/_dashboard-layout'

/**
 * The NIP-01 kind-0 fields this page edits. The read model answers a loose
 * profile shape (snake_case `display_name` and `picture` may appear), so the
 * page normalises it once on load.
 */
type ProfileFields = {
	name?: string
	displayName?: string
	nip05?: string
	picture?: string
	about?: string
	lud16?: string
	lud06?: string
	website?: string
	banner?: string
	image?: string
	[key: string]: string | number | undefined
}

const TEXT_FIELDS = ['name', 'displayName', 'about', 'nip05', 'lud16', 'lud06', 'website'] as const
type TextField = (typeof TEXT_FIELDS)[number]
type Draft = Record<TextField, string> & { banner?: string; image?: string }

const WALLETS = [
	['CoinOS', 'https://coinos.io'],
	['Primal', 'https://primal.net'],
	['LNBits', 'https://lnbits.com'],
	['Minibits', 'https://minibits.cash'],
	['Alby', 'https://getalby.com'],
] as const

/** Flatten a fetched kind-0 profile into the draft shape, mapping legacy keys. */
function toDraft(profile: ProfileFields | undefined): Draft {
	const loose = (profile ?? {}) as Record<string, unknown>
	const text = (key: string) => (typeof loose[key] === 'string' ? (loose[key] as string) : '')
	return {
		name: text('name'),
		displayName: text('displayName') || text('display_name'),
		about: text('about'),
		nip05: text('nip05'),
		lud16: text('lud16'),
		lud06: text('lud06'),
		website: text('website'),
		banner: text('banner') || undefined,
		image: text('image') || text('picture') || undefined,
	}
}

const sameDraft = (a: Draft, b: Draft) => TEXT_FIELDS.every((k) => a[k] === b[k]) && a.banner === b.banner && a.image === b.image

function Optional() {
	return <span className="text-muted-foreground font-normal">(optional)</span>
}

function Required({ children }: { children: ReactNode }) {
	return <span className="after:content-['*'] after:ml-0.5 after:text-red-500">{children}</span>
}

export const Route = createFileRoute('/_dashboard-layout/dashboard/account/profile')({
	component: ProfileComponent,
})

function ProfileComponent() {
	useDashboardTitle('Profile')
	const { user } = useStore(authStore)
	const pubkey = user?.pubkey

	// The signed-in user's own kind-0 profile: one entity, so a plain query.
	const options = profileByIdentifierQueryOptions(pubkey || '')
	const { data, isLoading: loadingProfile } = useQuery({ ...options, enabled: options.enabled && !!pubkey })
	const fetched = data?.profile as ProfileFields | undefined

	const [saved, setSaved] = useState<Draft | null>(null)
	const [draft, setDraft] = useState<Draft>(() => toDraft(undefined))

	useEffect(() => {
		if (!fetched) return
		const next = toDraft(fetched)
		setSaved(next)
		setDraft(next)
	}, [fetched])

	const update = useUpdateProfileMutation()
	const busy = loadingProfile || update.isPending
	const isNew = !saved
	const filled = draft.name.trim() !== '' && draft.displayName.trim() !== ''
	const dirty = useMemo(() => !saved || !sameDraft(saved, draft), [saved, draft])
	// A first profile can be created as soon as the required names are in.
	const canSave = filled && (isNew || (!loadingProfile && dirty))
	const saveLabel = busy ? 'Saving...' : !canSave ? 'Saved' : isNew ? 'Create Profile' : 'Save Changes'

	const set = (key: TextField) => (e: { target: { value: string } }) => setDraft((d) => ({ ...d, [key]: e.target.value }))

	const save = async () => {
		if (!pubkey) {
			toast.error('No active user')
			return
		}
		try {
			await update.mutateAsync(draft)
			setSaved(draft)
		} catch {
			// The mutation reports its own failure.
		}
	}

	if (!pubkey) {
		return (
			<div className="space-y-6">
				<h1 className="text-2xl font-bold">Profile</h1>
				<p>Please connect your Nostr account to manage your profile.</p>
			</div>
		)
	}

	const textInput = (key: TextField, label: ReactNode, placeholder: string, extra?: ReactNode) => (
		<div className="space-y-2" key={key}>
			<Label htmlFor={key}>
				{label}
				{extra}
			</Label>
			<Input
				id={key}
				name={key}
				value={draft[key]}
				onChange={set(key)}
				placeholder={placeholder}
				required={key === 'name' || key === 'displayName'}
			/>
		</div>
	)

	return (
		<div>
			<DashboardPageHeader title="Profile">
				<Button
					type="button"
					disabled={busy || !canSave}
					onClick={save}
					className="flex items-center gap-2 px-4 py-2 text-sm font-semibold"
					data-testid="profile-save-button-desktop"
				>
					{saveLabel}
				</Button>
			</DashboardPageHeader>
			<div className="space-y-6 p-4 lg:p-8">
				{loadingProfile ? (
					<div className="flex items-center justify-center p-8" role="status" aria-label="Loading">
						<div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
					</div>
				) : (
					<div className="space-y-4">
						<div className="space-y-2">
							<Label htmlFor="headerImage">
								Header Image <Optional />
							</Label>
							<ImageUploader
								src={draft.banner || null}
								index={-1}
								imagesLength={1}
								forSingle
								initialUrl={draft.banner}
								onSave={({ url }) => setDraft((d) => ({ ...d, banner: url }))}
								onDelete={() => {}}
								imageDimensionText="Recommended: 2000 × 400 px"
							/>
						</div>

						<div className="space-y-2">
							<Label htmlFor="profileImage">
								Profile Image <Optional />
							</Label>
							<ImageUploader
								src={draft.image || null}
								index={-1}
								imagesLength={1}
								forSingle
								initialUrl={draft.image}
								onSave={({ url }) => setDraft((d) => ({ ...d, image: url }))}
								onDelete={() => {}}
								imageDimensionText="Recommended: 400 × 400 px"
							/>
						</div>

						{textInput('name', <Required>Name</Required>, 'e.g John Doe')}
						{textInput('displayName', <Required>Display Name</Required>, 'e.g Bitcoin Merchant')}

						<div className="space-y-2">
							<Label htmlFor="about">
								About <Optional />
							</Label>
							<Textarea id="about" name="about" value={draft.about} onChange={set('about')} placeholder="Write a short bio" rows={4} />
						</div>

						{textInput(
							'nip05',
							<>
								Nostr Address (NIP05) <Optional />
							</>,
							'you@example.com',
						)}
						{textInput(
							'lud16',
							<>
								Lightning Address (LUD16) <Optional />
							</>,
							'you@walletprovider.com',
							<div className="text-xs text-muted-foreground mt-1 font-normal">
								Recommended wallets:{' '}
								{WALLETS.map(([name, href], i) => (
									<span key={name}>
										{i > 0 && ', '}
										<a href={href} target="_blank" rel="noopener noreferrer" className="underline hover:text-pink-500">
											{name}
										</a>
									</span>
								))}
							</div>,
						)}
						{textInput(
							'lud06',
							<>
								LNURL (LUD06) <Optional />
							</>,
							'LNURL...',
						)}
						{textInput(
							'website',
							<>
								Website <Optional />
							</>,
							'https://yourwebsite.com',
						)}

						<Button type="button" disabled={busy || !canSave} className="w-full lg:hidden" onClick={save} data-testid="profile-save-button">
							{saveLabel}
						</Button>
					</div>
				)}
			</div>
		</div>
	)
}
