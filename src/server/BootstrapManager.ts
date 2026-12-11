import type { NostrEvent } from '@nostr-dev-kit/ndk'
import { nip19 } from 'nostr-tools'
import type { BootstrapManager, AdminManager } from './types'
import { normaliseOwnerPk } from './EventPolicy'

const decodeNpub = (npub: string): string => {
	const { type, data } = nip19.decode(npub)
	if (type !== 'npub') throw new Error('not an npub')
	return data as string
}

/**
 * Bootstrap mode is the one window in which anyone may send the first setup
 * events. ADR-0018: it must only open once the server has positively checked
 * the relay and found no existing setup. Previously it opened on every start
 * (the server always passes an empty admin list) and stayed open until a new
 * setup event arrived, so after any restart a stranger could rewrite the
 * admin list.
 */
export class BootstrapManagerImpl implements BootstrapManager {
	private bootstrapMode: boolean = false
	private hasSetupEvent: boolean = false
	private adminManager: AdminManager

	constructor(adminManager: AdminManager, initialAdminCount: number = 0) {
		this.adminManager = adminManager
		this.bootstrapMode = initialAdminCount === 0

		if (this.bootstrapMode) {
			console.log('Bootstrap manager initialized in bootstrap mode')
		}
	}

	public isBootstrapMode(): boolean {
		return this.bootstrapMode
	}

	public exitBootstrapMode(): void {
		if (this.bootstrapMode) console.log('Exited bootstrap mode')
		this.bootstrapMode = false
	}

	/** Called only after the relay was reached and no setup event exists. */
	public enterBootstrapMode(): void {
		if (this.hasSetupEvent) return
		this.bootstrapMode = true
		console.log('No existing setup found on the relay; bootstrap mode open for first setup')
	}

	/** Called at start-up when an existing setup event was found on the relay. */
	public markExistingSetup(ownerPk: string | null): void {
		this.hasSetupEvent = true
		this.exitBootstrapMode()
		const owner = normaliseOwnerPk(ownerPk, decodeNpub)
		if (owner) {
			this.adminManager.setOwner(owner)
			console.log('Owner loaded from existing setup:', owner)
		} else {
			console.error('Existing setup has no valid ownerPk; owner-only actions are locked until it is fixed')
		}
	}

	/**
	 * Called after the validator accepted an app-settings event. In bootstrap
	 * mode this is the first setup and sets the owner. Afterwards only the
	 * owner can get here (see EventValidator), so a changed ownerPk is a
	 * deliberate hand-over signed by the current owner.
	 */
	public handleSetupEvent(event: NostrEvent): void {
		let owner: string | null = null
		try {
			owner = normaliseOwnerPk(JSON.parse(event.content)?.ownerPk, decodeNpub)
		} catch (e) {
			console.error('Failed to parse setup event content', e)
		}

		const wasBootstrap = this.bootstrapMode
		this.hasSetupEvent = true
		this.exitBootstrapMode()

		if (!owner) {
			console.error('Setup event has no valid ownerPk; owner left unchanged')
			return
		}

		const previous = this.adminManager.getOwner()
		if (previous !== owner) {
			this.adminManager.setOwner(owner)
			console.log(wasBootstrap ? `Owner set during bootstrap: ${owner}` : `Ownership handed over by ${previous} to ${owner}`)
		}
	}

	public hasSetup(): boolean {
		return this.hasSetupEvent
	}
}
