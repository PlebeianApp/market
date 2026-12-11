import type { NostrEvent } from '@nostr-dev-kit/ndk'

/**
 * ADR-0018: the closed list of events the server will re-sign with the app key.
 *
 * Every event sent to the server's WebSocket is classified here exactly once.
 * The validator decides who may send each class; the handler uses the same
 * class to update in-memory state. Anything not on this list is refused, so
 * being an admin no longer means "can publish anything as the app".
 */
export type EventClass =
	| 'appSettings' // kind 31990 — owner only
	| 'adminList' // kind 30000 d=admins — owner only
	| 'editorList' // kind 30000 d=editors — owner or admin
	| 'blacklist' // kind 10000 — owner, admin or editor
	| 'featuredProducts' // kind 30405 d=featured_products — owner or admin
	| 'featuredCollections' // kind 30003 d=featured_collections — owner or admin
	| 'featuredUsers' // kind 30000 d=featured_users — owner or admin
	| 'notAllowed'

export const APP_SETTINGS_D_TAG = 'plebeian-market-handler'

/** Returns every d tag value. Events with more than one d tag are refused. */
function dTags(event: Pick<NostrEvent, 'tags'>): string[] {
	return (event.tags ?? []).filter((t) => t[0] === 'd').map((t) => t[1] ?? '')
}

export function classifyEvent(event: Pick<NostrEvent, 'kind' | 'tags'>): EventClass {
	const ds = dTags(event)
	// A second d tag would let the relay index the event under one address
	// while the server treats it as another. Refuse rather than guess.
	if (ds.length > 1) return 'notAllowed'
	const d = ds[0]

	switch (event.kind) {
		// Every kind 31990 is treated as app settings, whatever its content.
		// Previously only content containing '"name":' was, so an admin could
		// replace the settings by sending one without a name.
		case 31990:
			return d === APP_SETTINGS_D_TAG ? 'appSettings' : 'notAllowed'
		case 30000:
			if (d === 'admins') return 'adminList'
			if (d === 'editors') return 'editorList'
			if (d === 'featured_users') return 'featuredUsers'
			// vanity-urls and nip05-names are written by the server itself
			// after a paid zap; clients must never be able to submit them.
			return 'notAllowed'
		case 10000:
			return 'blacklist'
		case 30405:
			return d === 'featured_products' ? 'featuredProducts' : 'notAllowed'
		case 30003:
			return d === 'featured_collections' ? 'featuredCollections' : 'notAllowed'
		default:
			return 'notAllowed'
	}
}

/** Normalises an owner value from settings content (hex or npub) to hex, or null. */
export function normaliseOwnerPk(value: unknown, decodeNpub: (npub: string) => string): string | null {
	if (typeof value !== 'string' || value.length === 0) return null
	let pk = value
	if (pk.startsWith('npub')) {
		try {
			pk = decodeNpub(pk)
		} catch {
			return null
		}
	}
	return /^[0-9a-f]{64}$/.test(pk) ? pk : null
}
