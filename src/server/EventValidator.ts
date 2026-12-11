import type { NostrEvent } from '@nostr-dev-kit/ndk'
import { getPublicKey, nip19 } from 'nostr-tools'
import type { EventValidationResult, AdminManager, EditorManager, BootstrapManager } from './types'
import { bytesFromHex } from '../lib/utils/keyConversion'
import { classifyEvent, normaliseOwnerPk, type EventClass } from './EventPolicy'

const decodeNpub = (npub: string): string => {
	const { type, data } = nip19.decode(npub)
	if (type !== 'npub') throw new Error('not an npub')
	return data as string
}

/**
 * Decides whether the server will re-sign an incoming event with the app key.
 *
 * ADR-0018 rules, enforced here and not only in the browser:
 * - app settings (31990) and the admin list (30000 d=admins): owner only;
 * - an admin list must include the owner;
 * - editor list and featured lists: owner or admin;
 * - blacklist (10000): owner, admin or editor;
 * - any other event: refused.
 * Bootstrap mode (first setup, confirmed against the relay) accepts the setup
 * events from anyone, as before.
 */
export class EventValidator {
	private appPubkey: string
	private adminManager: AdminManager
	private editorManager: EditorManager
	private bootstrapManager: BootstrapManager

	constructor(appPrivateKey: string, adminManager: AdminManager, editorManager: EditorManager, bootstrapManager: BootstrapManager) {
		this.appPubkey = getPublicKey(bytesFromHex(appPrivateKey))
		this.adminManager = adminManager
		this.editorManager = editorManager
		this.bootstrapManager = bootstrapManager
	}

	public validateEvent(event: NostrEvent): EventValidationResult {
		const eventClass = classifyEvent(event)

		switch (eventClass) {
			case 'appSettings':
				return this.validateAppSettings(event)
			case 'adminList':
				return this.validateAdminList(event)
			case 'editorList':
				return this.bootstrapManager.isBootstrapMode() ? ok() : this.requireAdmin(event, 'Editor list')
			case 'featuredProducts':
			case 'featuredCollections':
			case 'featuredUsers':
				return this.requireAdmin(event, 'Featured list')
			case 'blacklist':
				return this.isAdmin(event.pubkey) || this.editorManager.isEditor(event.pubkey)
					? ok()
					: deny('Blacklist event rejected: not from admin or editor')
			case 'notAllowed':
			default:
				return deny(`Event rejected: kind ${event.kind} is not on the list the server will sign`)
		}
	}

	/** Exposed for the handler so both use one classification. */
	public classify(event: NostrEvent): EventClass {
		return classifyEvent(event)
	}

	private validateAppSettings(event: NostrEvent): EventValidationResult {
		if (this.bootstrapManager.isBootstrapMode()) return ok()

		if (!this.isOwnerOrApp(event.pubkey)) {
			return deny('App settings rejected: only the owner can change app settings')
		}

		let ownerPk: string | null = null
		try {
			ownerPk = normaliseOwnerPk(JSON.parse(event.content)?.ownerPk, decodeNpub)
		} catch {
			return deny('App settings rejected: content is not valid JSON')
		}
		if (!ownerPk) {
			return deny('App settings rejected: ownerPk is missing or invalid')
		}
		return ok()
	}

	private validateAdminList(event: NostrEvent): EventValidationResult {
		if (this.bootstrapManager.isBootstrapMode()) return ok()

		if (!this.isOwnerOrApp(event.pubkey)) {
			return deny('Admin list rejected: only the owner can add or remove admins')
		}

		const owner = this.adminManager.getOwner()
		const listed = event.tags.some((t) => t[0] === 'p' && t[1] === owner)
		if (!listed) {
			return deny('Admin list rejected: the owner must stay on the admin list')
		}
		return ok()
	}

	private requireAdmin(event: NostrEvent, label: string): EventValidationResult {
		return this.isAdmin(event.pubkey) ? ok() : deny(`${label} rejected: not from admin`)
	}

	private isAdmin(pubkey: string): boolean {
		return this.adminManager.isAdmin(pubkey) || this.adminManager.isOwner(pubkey)
	}

	/** Fails closed: if the owner is not known yet, only the app key passes. */
	private isOwnerOrApp(pubkey: string): boolean {
		return pubkey === this.appPubkey || this.adminManager.isOwner(pubkey)
	}
}

const ok = (): EventValidationResult => ({ isValid: true })
const deny = (reason: string): EventValidationResult => ({ isValid: false, reason })
