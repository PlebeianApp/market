import { Store } from '@tanstack/store'
import { CURRENCIES } from '@/lib/constants'

export type DrawerType = 'cart' | 'createProduct' | 'createCollection' | 'conversation'
export type DialogType = 'login' | 'signup' | 'checkout' | 'product-details' | 'scan-qr' | 'v4v-setup' | 'terms' | 'nsfw-confirmation'
export type ToastType = 'success' | 'error' | 'warning' | 'info'
export type SupportedCurrency = (typeof CURRENCIES)[number]

export interface Toast {
	id: string
	type: ToastType
	message: string
	duration?: number
}

/** Where the shopper came from, so product and collection pages can offer a way back. */
export type NavigationState = {
	productSourcePath: string | null
	collectionSourcePath?: string | null
	/** The first results page in a browsing run; kept until navigation is cleared. */
	originalResultsPath: string | null
}

export interface DashboardHeaderAction {
	label: string
	onClick: () => void
}

export interface UIState {
	drawers: Record<DrawerType, boolean>
	dialogs: Record<DialogType, boolean>
	toasts: Toast[]
	/** Id of whichever drawer, dialog or menu was opened last, e.g. `drawer-cart`. */
	activeElement?: string
	dialogCallbacks?: Partial<Record<DialogType, any>>
	dashboardTitle: string
	dashboardHeaderAction: DashboardHeaderAction | null
	mobileMenuOpen: boolean
	navigation: NavigationState
	selectedCurrency: SupportedCurrency
	/** Pubkey of the conversation the conversation drawer should show. */
	conversationPubkey: string | null
	showNSFWContent: boolean
}

const DRAWERS: DrawerType[] = ['cart', 'createProduct', 'createCollection', 'conversation']
const DIALOGS: DialogType[] = ['login', 'signup', 'checkout', 'product-details', 'scan-qr', 'v4v-setup', 'terms', 'nsfw-confirmation']
const allFalse = <K extends string>(keys: K[]) => Object.fromEntries(keys.map((k) => [k, false])) as Record<K, boolean>

const hasStorage = typeof window !== 'undefined'
const readStored = (key: string) => (hasStorage ? localStorage.getItem(key) : null)
const writeStored = (key: string, value: string) => hasStorage && localStorage.setItem(key, value)

const storedCurrency = readStored('selectedCurrency') as SupportedCurrency | null

export const uiStore = new Store<UIState>({
	drawers: allFalse(DRAWERS),
	dialogs: allFalse(DIALOGS),
	toasts: [],
	dialogCallbacks: {},
	dashboardTitle: 'DASHBOARD',
	dashboardHeaderAction: null,
	mobileMenuOpen: false,
	navigation: { productSourcePath: null, originalResultsPath: null },
	selectedCurrency: storedCurrency && CURRENCIES.includes(storedCurrency) ? storedCurrency : 'USD',
	conversationPubkey: null,
	showNSFWContent: readStored('showNSFWContent') === 'true',
})

/** Shallow-merge a partial update computed from the current state. */
const patch = (fn: (s: UIState) => Partial<UIState>) => uiStore.setState((s) => ({ ...s, ...fn(s) }))

/** Clear `activeElement` only if it still points at the element being closed. */
const release = (s: UIState, id: string) => (s.activeElement === id ? undefined : s.activeElement)

const setDrawer = (drawer: DrawerType, open: (current: boolean) => boolean) =>
	patch((s) => {
		const next = open(s.drawers[drawer])
		const id = `drawer-${drawer}`
		return { drawers: { ...s.drawers, [drawer]: next }, activeElement: next ? id : release(s, id) }
	})

const setMenu = (open: (current: boolean) => boolean) =>
	patch((s) => {
		const next = open(s.mobileMenuOpen)
		return { mobileMenuOpen: next, activeElement: next ? 'mobile-menu' : release(s, 'mobile-menu') }
	})

const setSourcePath = (key: 'productSourcePath' | 'collectionSourcePath', path: string | null) =>
	patch((s) => ({
		navigation: { ...s.navigation, [key]: path, originalResultsPath: s.navigation.originalResultsPath || path },
	}))

const setNSFW = (show: boolean) => {
	writeStored('showNSFWContent', String(show))
	patch((s) => ({ showNSFWContent: show, dialogs: show ? { ...s.dialogs, 'nsfw-confirmation': false } : s.dialogs }))
}

let toastCount = 0

export const uiActions = {
	openDrawer: (drawer: DrawerType) => setDrawer(drawer, () => true),
	closeDrawer: (drawer: DrawerType) => setDrawer(drawer, () => false),
	toggleDrawer: (drawer: DrawerType) => setDrawer(drawer, (open) => !open),

	openDialog: (dialog: DialogType, callback?: any) =>
		patch((s) => ({
			dialogs: { ...s.dialogs, [dialog]: true },
			dialogCallbacks: { ...s.dialogCallbacks, [dialog]: callback },
			activeElement: `dialog-${dialog}`,
		})),
	closeDialog: (dialog: DialogType) =>
		patch((s) => {
			const { [dialog]: _dropped, ...dialogCallbacks } = s.dialogCallbacks ?? {}
			return { dialogs: { ...s.dialogs, [dialog]: false }, dialogCallbacks, activeElement: release(s, `dialog-${dialog}`) }
		}),
	toggleDialog: (dialog: DialogType) =>
		patch((s) => {
			const next = !s.dialogs[dialog]
			return { dialogs: { ...s.dialogs, [dialog]: next }, activeElement: next ? `dialog-${dialog}` : undefined }
		}),

	closeAll: () => patch(() => ({ drawers: allFalse(DRAWERS), dialogs: allFalse(DIALOGS), activeElement: undefined })),

	/** Show a toast; it removes itself after `duration` ms (5s by default). Returns its id. */
	addToast: (toast: Omit<Toast, 'id'>) => {
		const id = `toast-${++toastCount}`
		patch((s) => ({ toasts: [...s.toasts, { ...toast, id }] }))
		setTimeout(() => uiActions.removeToast(id), toast.duration || 5000)
		return id
	},
	removeToast: (id: string) => patch((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
	clearToasts: () => patch(() => ({ toasts: [] })),

	openMobileMenu: () => setMenu(() => true),
	closeMobileMenu: () => setMenu(() => false),
	toggleMobileMenu: () => setMenu((open) => !open),

	setDashboardTitle: (dashboardTitle: string) => patch(() => ({ dashboardTitle })),
	setDashboardHeaderAction: (dashboardHeaderAction: DashboardHeaderAction | null) => patch(() => ({ dashboardHeaderAction })),
	clearDashboardHeaderAction: () => patch(() => ({ dashboardHeaderAction: null })),

	setProductSourcePath: (path: string | null) => setSourcePath('productSourcePath', path),
	setCollectionSourcePath: (path: string | null) => setSourcePath('collectionSourcePath', path),
	clearProductNavigation: () => patch(() => ({ navigation: { productSourcePath: null, originalResultsPath: null } })),

	setCurrency: (selectedCurrency: SupportedCurrency) => {
		writeStored('selectedCurrency', selectedCurrency)
		patch(() => ({ selectedCurrency }))
	},

	openConversation: (pubkey: string) =>
		patch((s) => ({
			conversationPubkey: pubkey,
			drawers: { ...s.drawers, conversation: true },
			activeElement: 'drawer-conversation',
		})),
	closeConversation: () =>
		patch((s) => ({
			conversationPubkey: null,
			drawers: { ...s.drawers, conversation: false },
			activeElement: release(s, 'drawer-conversation'),
		})),

	enableNSFWContent: () => setNSFW(true),
	disableNSFWContent: () => setNSFW(false),
	openNSFWConfirmation: () => patch((s) => ({ dialogs: { ...s.dialogs, 'nsfw-confirmation': true } })),
}

/** Snapshot of the UI state plus its actions (not reactive; use `useStore(uiStore)` in components). */
export const useUI = () => ({ ...uiStore.state, ...uiActions })
