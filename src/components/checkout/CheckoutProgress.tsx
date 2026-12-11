import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { ChevronLeft } from 'lucide-react'

interface CheckoutProgressProps {
	currentStepNumber: number
	totalSteps: number
	progress: number
	stepDescription: string
	onBackClick: () => void
	showBackButton?: boolean
}

/** Checkout's pinned top bar: an optional Back button, then "step n of m" over a progress bar. */
export function CheckoutProgress(props: CheckoutProgressProps) {
	const { currentStepNumber: step, totalSteps: steps, progress, stepDescription, onBackClick, showBackButton = true } = props
	return (
		<nav aria-label="Checkout progress" className="sticky top-0 z-50 flex items-center gap-3 bg-white px-4 py-3 lg:gap-4 lg:p-4">
			{showBackButton ? (
				<Button
					variant="ghost"
					onClick={onBackClick}
					aria-label="Go back in checkout"
					className="h-8 shrink-0 gap-1 px-2 text-sm lg:h-10 lg:px-3"
				>
					<ChevronLeft className="size-4" />
					Back
				</Button>
			) : null}
			<div className="grid min-w-0 flex-1 gap-1 lg:gap-2">
				<p className="flex justify-between gap-2 text-xs text-gray-600 lg:text-sm">
					<b className="font-medium">{`${step}/${steps}`}</b>
					<span className="truncate">{stepDescription}</span>
				</p>
				<Progress value={progress} className="h-1.5 lg:h-2" />
			</div>
		</nav>
	)
}
