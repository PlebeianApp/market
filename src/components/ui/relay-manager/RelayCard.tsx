import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import type { NDKRelay } from '@nostr-dev-kit/ndk'
import { NDKRelayStatus } from '@nostr-dev-kit/ndk'
import { Trash2, Wifi, WifiOff, Globe } from 'lucide-react'
import { useState, useEffect } from 'react'

interface RelayCardProps {
	relay: NDKRelay
	onRemove: (relayUrl: string) => void
	type: 'explicit' | 'outbox'
}

export function RelayCard({ relay, onRemove, type }: RelayCardProps) {
	const [status, setStatus] = useState<'connected' | 'connecting' | 'disconnected'>('disconnected')

	useEffect(() => {
		const updateStatus = () => {
			try {
				if (relay?.connectivity?.status === NDKRelayStatus.CONNECTED) {
					setStatus('connected')
				} else if (relay?.connectivity?.status === NDKRelayStatus.CONNECTING) {
					setStatus('connecting')
				} else {
					setStatus('disconnected')
				}
			} catch (error) {
				console.error('Failed to get relay status:', error)
				setStatus('disconnected')
			}
		}

		// Initial status
		updateStatus()

		// Listen for status changes - wrap in try/catch
		try {
			relay.on('connect', updateStatus)
			relay.on('disconnect', updateStatus)
		} catch (error) {
			console.error('Failed to attach relay status listeners:', error)
		}

		return () => {
			try {
				relay.off('connect', updateStatus)
				relay.off('disconnect', updateStatus)
			} catch (error) {
				console.error('Failed to remove relay status listeners:', error)
			}
		}
	}, [relay])

	const getStatusIcon = () => {
		switch (status) {
			case 'connected':
				return <Wifi className="w-4 h-4 text-green-500" />
			case 'connecting':
				return <Wifi className="w-4 h-4 text-yellow-500 animate-pulse" />
			default:
				return <WifiOff className="w-4 h-4 text-red-500" />
		}
	}

	const getStatusBadge = () => {
		switch (status) {
			case 'connected':
				return (
					<Badge variant="outline" className="text-green-700 border-green-300 bg-green-50">
						Connected
					</Badge>
				)
			case 'connecting':
				return (
					<Badge variant="outline" className="text-yellow-700 border-yellow-300 bg-yellow-50">
						Connecting
					</Badge>
				)
			default:
				return (
					<Badge variant="outline" className="text-red-700 border-red-300 bg-red-50">
						Disconnected
					</Badge>
				)
		}
	}

	const host = hostOf(relay.url)

	return (
		<li className="flex flex-col items-start gap-2 rounded-md border p-3 transition-colors hover:bg-gray-50 sm:flex-row sm:items-center sm:justify-between">
			<div className="flex w-full min-w-0 items-center gap-3 sm:w-auto sm:flex-1">
				{getStatusIcon()}
				<div className="min-w-0 flex-1">
					<p className="mb-1 flex flex-wrap items-center gap-2 text-sm font-medium">
						<Globe className="size-3 shrink-0 text-gray-400" />
						<span className="truncate">{host}</span>
						<Badge variant="secondary" className="shrink-0 text-xs">
							{type}
						</Badge>
					</p>
					<p className="truncate text-xs break-all text-gray-500">{relay.url}</p>
				</div>
			</div>
			<div className="flex shrink-0 items-center gap-2 self-end sm:self-auto">
				{getStatusBadge()}
				{type === 'explicit' ? (
					<Button variant="ghost" size="sm" aria-label={`Remove ${relay.url}`} onClick={() => onRemove(relay.url)} className="text-gray-500 hover:text-red-600">
						<Trash2 className="size-4" />
					</Button>
				) : null}
			</div>
		</li>
	)
}

/** A relay URL's host name, or the URL itself if it doesn't parse. */
function hostOf(url: string) {
	try {
		return new URL(url).hostname
	} catch {
		return url
	}
}
