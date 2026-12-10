/**
 * ADR-0018 — owner authority and the list of events the server will sign.
 *
 * Reproduces the reported bug (an admin could remove the owner through the
 * app-settings and admin-list events) and the restart hole (bootstrap mode
 * re-opened on every start), and pins the fixed behaviour.
 */
import { describe, expect, test, beforeEach } from 'bun:test'
import { finalizeEvent, generateSecretKey, getPublicKey } from 'nostr-tools/pure'
import { nip19 } from 'nostr-tools'
import { AdminManagerImpl } from '../AdminManager'
import { EditorManagerImpl } from '../EditorManager'
import { BootstrapManagerImpl } from '../BootstrapManager'
import { EventValidator } from '../EventValidator'
import { classifyEvent } from '../EventPolicy'

const hex = (b: Uint8Array) => Buffer.from(b).toString('hex')
const key = () => {
	const sk = generateSecretKey()
	return { sk, pk: getPublicKey(sk) }
}

const app = key()
const owner = key()
const admin = key()
const editor = key()
const stranger = key()

const now = () => Math.floor(Date.now() / 1000)
const adminList = (by: Uint8Array, ps: string[]) =>
	finalizeEvent({ kind: 30000, created_at: now(), tags: [['d', 'admins'], ...ps.map((p) => ['p', p])], content: '' }, by)
const editorList = (by: Uint8Array, ps: string[]) =>
	finalizeEvent({ kind: 30000, created_at: now(), tags: [['d', 'editors'], ...ps.map((p) => ['p', p])], content: '' }, by)
const settings = (by: Uint8Array, content: Record<string, unknown>, d = 'plebeian-market-handler') =>
	finalizeEvent({ kind: 31990, created_at: now(), tags: [['d', d]], content: JSON.stringify(content) }, by)

/** A running instance after restart: setup exists, owner + one admin. */
function runningInstance() {
	const am = new AdminManagerImpl([])
	const em = new EditorManagerImpl()
	const bm = new BootstrapManagerImpl(am, 0)
	bm.exitBootstrapMode() // EventHandler.initialize starts locked
	bm.markExistingSetup(owner.pk) // NDKService found the settings event
	am.updateFromEvent(adminList(owner.sk, [owner.pk, admin.pk]))
	em.addEditor(editor.pk)
	const v = new EventValidator(hex(app.sk), am, em, bm)
	return { am, em, bm, v }
}

describe('restart no longer re-opens first setup', () => {
	test('stranger cannot replace the admin list after restart', () => {
		const { v, bm } = runningInstance()
		expect(bm.isBootstrapMode()).toBe(false)
		expect(v.validateEvent(adminList(stranger.sk, [stranger.pk])).isValid).toBe(false)
	})

	test('stranger cannot publish settings after restart', () => {
		const { v } = runningInstance()
		expect(v.validateEvent(settings(stranger.sk, { name: 'x', ownerPk: stranger.pk })).isValid).toBe(false)
	})

	test('server stays locked when the relay check never confirmed "no setup"', () => {
		const am = new AdminManagerImpl([])
		const bm = new BootstrapManagerImpl(am, 0)
		bm.exitBootstrapMode() // started locked; relay unreachable so never opened
		const v = new EventValidator(hex(app.sk), am, new EditorManagerImpl(), bm)
		expect(v.validateEvent(settings(stranger.sk, { name: 'x', ownerPk: stranger.pk })).isValid).toBe(false)
		expect(v.validateEvent(adminList(stranger.sk, [stranger.pk])).isValid).toBe(false)
	})

	test('a genuinely fresh install still allows first setup, which then locks', () => {
		const am = new AdminManagerImpl([])
		const bm = new BootstrapManagerImpl(am, 0)
		bm.exitBootstrapMode()
		bm.enterBootstrapMode() // relay reached, no settings event found
		const v = new EventValidator(hex(app.sk), am, new EditorManagerImpl(), bm)
		const throwaway = generateSecretKey() // setup.tsx signs with a throwaway key
		const first = settings(throwaway, { name: 'x', ownerPk: owner.pk })
		expect(v.validateEvent(adminList(throwaway, [owner.pk])).isValid).toBe(true)
		expect(v.validateEvent(first).isValid).toBe(true)
		bm.handleSetupEvent(first)
		expect(bm.isBootstrapMode()).toBe(false)
		expect(am.getOwner()).toBe(owner.pk)
		expect(v.validateEvent(settings(stranger.sk, { name: 'y', ownerPk: stranger.pk })).isValid).toBe(false)
	})

	test('first setup accepts an npub ownerPk', () => {
		const am = new AdminManagerImpl([])
		const bm = new BootstrapManagerImpl(am, 0)
		bm.handleSetupEvent(settings(generateSecretKey(), { name: 'x', ownerPk: nip19.npubEncode(owner.pk) }))
		expect(am.getOwner()).toBe(owner.pk)
	})
})

describe('admins cannot remove or replace the owner', () => {
	test('admin cannot publish app settings', () => {
		const { v } = runningInstance()
		expect(v.validateEvent(settings(admin.sk, { name: 'x', ownerPk: owner.pk })).isValid).toBe(false)
		expect(v.validateEvent(settings(admin.sk, { name: 'x', ownerPk: admin.pk })).isValid).toBe(false)
	})

	test('admin cannot slip settings through without a "name" field', () => {
		const { v } = runningInstance()
		expect(v.validateEvent(settings(admin.sk, { ownerPk: admin.pk })).isValid).toBe(false)
	})

	test('admin cannot publish an admin list, with or without the owner', () => {
		const { v } = runningInstance()
		expect(v.validateEvent(adminList(admin.sk, [admin.pk])).isValid).toBe(false)
		expect(v.validateEvent(adminList(admin.sk, [admin.pk, owner.pk])).isValid).toBe(false)
	})

	test('a double d tag cannot disguise an admin list', () => {
		const { v } = runningInstance()
		const sneaky = finalizeEvent(
			{
				kind: 30000,
				created_at: now(),
				tags: [
					['d', 'featured_users'],
					['d', 'admins'],
					['p', admin.pk],
				],
				content: '',
			},
			admin.sk,
		)
		expect(classifyEvent(sneaky)).toBe('notAllowed')
		expect(v.validateEvent(sneaky).isValid).toBe(false)
	})

	test('an admin list stored without the owner still keeps the owner as admin', () => {
		const { am } = runningInstance()
		am.updateFromEvent(adminList(app.sk, [admin.pk])) // e.g. a list published before the fix
		expect(am.isAdmin(owner.pk)).toBe(true)
		expect(am.isOwner(owner.pk)).toBe(true)
	})
})

describe('owner keeps full control', () => {
	test('owner can update settings', () => {
		const { v } = runningInstance()
		expect(v.validateEvent(settings(owner.sk, { name: 'new name', ownerPk: owner.pk })).isValid).toBe(true)
	})

	test('owner cannot save settings with a missing ownerPk', () => {
		const { v } = runningInstance()
		expect(v.validateEvent(settings(owner.sk, { name: 'x' })).isValid).toBe(false)
	})

	test('owner can add and remove admins but cannot drop themself', () => {
		const { v } = runningInstance()
		expect(v.validateEvent(adminList(owner.sk, [owner.pk, admin.pk, stranger.pk])).isValid).toBe(true)
		expect(v.validateEvent(adminList(owner.sk, [owner.pk])).isValid).toBe(true)
		expect(v.validateEvent(adminList(owner.sk, [admin.pk])).isValid).toBe(false)
	})

	test('owner can hand over ownership by signing new settings', () => {
		const { v, bm, am } = runningInstance()
		const handover = settings(owner.sk, { name: 'x', ownerPk: admin.pk })
		expect(v.validateEvent(handover).isValid).toBe(true)
		bm.handleSetupEvent(handover)
		expect(am.getOwner()).toBe(admin.pk)
		expect(v.validateEvent(settings(owner.sk, { name: 'x', ownerPk: owner.pk })).isValid).toBe(false)
	})
})

describe('the server signs only the listed events', () => {
	test('admin and editor keep their normal jobs', () => {
		const { v } = runningInstance()
		expect(v.validateEvent(editorList(admin.sk, [editor.pk])).isValid).toBe(true)
		const blacklist = finalizeEvent({ kind: 10000, created_at: now(), tags: [['p', stranger.pk]], content: '' }, editor.sk)
		expect(v.validateEvent(blacklist).isValid).toBe(true)
		const featured = finalizeEvent({ kind: 30405, created_at: now(), tags: [['d', 'featured_products']], content: '' }, admin.sk)
		expect(v.validateEvent(featured).isValid).toBe(true)
	})

	test('editor cannot change the editor list', () => {
		const { v } = runningInstance()
		expect(v.validateEvent(editorList(editor.sk, [editor.pk, stranger.pk])).isValid).toBe(false)
	})

	test('admin cannot get arbitrary events signed as the app', () => {
		const { v } = runningInstance()
		for (const kind of [0, 1, 3, 5, 7, 9735, 30023, 30078]) {
			const e = finalizeEvent({ kind, created_at: now(), tags: [], content: 'x' }, admin.sk)
			expect(v.validateEvent(e).isValid).toBe(false)
		}
	})

	test('admin cannot rewrite the paid vanity or NIP-05 registries', () => {
		const { v } = runningInstance()
		for (const d of ['vanity-urls', 'nip05-names']) {
			const e = finalizeEvent({ kind: 30000, created_at: now(), tags: [['d', d]], content: '' }, admin.sk)
			expect(v.validateEvent(e).isValid).toBe(false)
		}
	})
})
