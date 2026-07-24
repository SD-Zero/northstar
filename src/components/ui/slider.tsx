import * as React from "react"
import * as SliderPrimitive from "@radix-ui/react-slider"

import { cn } from "@/lib/utils"

interface SliderProps extends React.ComponentPropsWithoutRef<typeof SliderPrimitive.Root> {
  trackClassName?: string;
  rangeClassName?: string;
}

const Slider = React.forwardRef<
  React.ElementRef<typeof SliderPrimitive.Root>,
  SliderProps
>(({ className, trackClassName, rangeClassName, ...props }, ref) => {
  const isVertical = props.orientation === 'vertical';
  return (
    <SliderPrimitive.Root
      ref={ref}
      className={cn(
        "relative flex touch-none select-none",
        isVertical ? "flex-col items-center" : "w-full items-center",
        className
      )}
      {...props}
    >
      <SliderPrimitive.Track className={cn(
        "relative overflow-hidden rounded-full bg-primary/20",
        isVertical ? "w-1.5 flex-1" : "h-1.5 w-full grow",
        trackClassName
      )}>
        <SliderPrimitive.Range className={cn(
          "absolute bg-primary",
          isVertical ? "w-full" : "h-full",
          rangeClassName
        )} />
      </SliderPrimitive.Track>
      <SliderPrimitive.Thumb className="block h-4 w-4 rounded-full border border-primary/50 bg-background shadow transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50" />
    </SliderPrimitive.Root>
  );
})
Slider.displayName = SliderPrimitive.Root.displayName

export { Slider }
