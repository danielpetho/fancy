"use client"

import GlowStarButton from "@/fancy/components/blocks/glow-star-button"

export default function GlowStarButtonDemo() {
  return (
    <div className="relative flex h-full w-full items-center justify-center bg-[#f6f6f4] dark:bg-[#0c0c0e]">
      <GlowStarButton count={4269} />

      <p className="absolute bottom-5 left-1/2 -translate-x-1/2 whitespace-nowrap text-xs text-black/40 dark:text-white/35">
        bring the cursor close to charge the star, then click
      </p>
    </div>
  )
}
