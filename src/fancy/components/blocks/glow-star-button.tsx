// author: Dhruv Sharma <https://github.com/dhruxvsharma>

"use client"

import {
  forwardRef,
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from "react"
import {
  animate,
  AnimatePresence,
  motion,
  useAnimationFrame,
  useMotionValue,
  useReducedMotion,
  type HTMLMotionProps,
  type MotionValue,
} from "motion/react"

import { cn } from "@/lib/utils"

/*
 * The plastic glow-in-the-dark star from a bedroom ceiling, as a "Star on GitHub" button.
 *
 * The cursor is a lamp: the closer it gets to the star, the faster the star charges, and once the
 * lamp moves away the charge fades the way real phosphor does (dI/dt = -k·I²): quickly at first,
 * then it lingers. Starring lights the star up for good, sends one shimmer across the button, and
 * rolls the count over.
 */

interface GlowStarButtonProps
  extends Omit<HTMLMotionProps<"button">, "children" | "onClick"> {
  /**
   * The label.
   * @default "Star on GitHub"
   */
  children?: ReactNode
  /**
   * The count before your own star. One is added while starred. Leave it out to hide the count.
   */
  count?: number
  /**
   * Whether the star is given (controlled).
   */
  starred?: boolean
  /**
   * Whether the star starts out given (uncontrolled).
   * @default false
   */
  defaultStarred?: boolean
  /**
   * Called with the new state when the button is clicked.
   */
  onStarredChange?: (starred: boolean) => void
  /**
   * The theme. Left out, it follows the `dark` class like the rest of your Tailwind styles.
   */
  variant?: "light" | "dark"
  /**
   * Called before the star is toggled. Call `event.preventDefault()` to stop the toggle.
   */
  onClick?: (event: MouseEvent<HTMLButtonElement>) => void
  /**
   * How far the cursor reaches as a lamp, in pixels from the centre of the star.
   * @default 160
   */
  chargeRadius?: number
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))

/** A five-point star with softened points, the way moulded plastic comes out. */
function roundedStar(
  cx: number,
  cy: number,
  R: number,
  ratio: number,
  round: number
) {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const a = ((-90 + i * 36) * Math.PI) / 180
    const r = i % 2 ? R * ratio : R
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)]
  })
  let d = ""
  pts.forEach((p, i) => {
    const prev = pts[(i + 9) % 10]
    const next = pts[(i + 1) % 10]
    const k = i % 2 ? round * 0.55 : round
    const a = [p[0] + (prev[0] - p[0]) * k, p[1] + (prev[1] - p[1]) * k]
    const b = [p[0] + (next[0] - p[0]) * k, p[1] + (next[1] - p[1]) * k]
    d += `${i ? "L" : "M"}${a[0].toFixed(2)} ${a[1].toFixed(2)}Q${p[0].toFixed(2)} ${p[1].toFixed(2)} ${b[0].toFixed(2)} ${b[1].toFixed(2)}`
  })
  return d + "Z"
}

const STAR = roundedStar(12, 12.9, 10.6, 0.5, 0.22)
/** The star's outline in a 24 × 24 box, for drawing matching stars around the button. */
export const glowStarPath = STAR

/*
 * The palettes. The frame loop writes two numbers onto the button: --gs-e (the star's charge) and
 * the pointer light on the border. Each theme mixes its own colours from them.
 */
const STYLES = `
@property --gs-t1 { syntax: "<color>"; inherits: true; initial-value: #888; }
@property --gs-t2 { syntax: "<color>"; inherits: true; initial-value: #888; }
@property --gs-h { syntax: "<number>"; inherits: true; initial-value: 0; }
[data-glow-star] {
  --gs-top: #ffffff;
  --gs-mid: #fbfbfb;
  --gs-bot: #f1f1f2;
  --gs-edge-top: rgb(0 0 0 / .06);
  --gs-edge-bot: rgb(0 0 0 / .16);
  --gs-edge-lit: rgb(0 0 0 / .1);
  --gs-hi: #ffffff;
  --gs-shadow: rgb(24 24 27 / .12);
  --gs-text-top: #4a4a52;
  --gs-text-bot: #0b0b0d;
  --gs-num-top: #7a7a83;
  --gs-num-bot: #4a4a52;
  --gs-well-top: #ededef;
  --gs-well-bot: #f8f8f9;
  --gs-well-shade: rgb(0 0 0 / .09);
  --gs-plastic: #e4e7d8;
  --gs-plastic-edge: rgb(44 52 30 / .36);
  --gs-sheen: .75;
  --gs-phosphor: #8be476;
  --gs-glow: #32c25a;
  --gs-ink-top: #34b058;
  --gs-ink-bot: #12652a;
  --gs-shimmer: rgb(255 255 255 / .9);
  --gs-shimmer-tint: rgb(52 194 90 / .16);
  --gs-seen: .6;
}
.dark [data-glow-star]:not([data-variant="light"]),
[data-glow-star][data-variant="dark"] {
  --gs-top: #202024;
  --gs-mid: #19191c;
  --gs-bot: #131316;
  --gs-edge-top: rgb(255 255 255 / .12);
  --gs-edge-bot: rgb(255 255 255 / .06);
  --gs-edge-lit: rgb(255 255 255 / .22);
  --gs-hi: rgb(255 255 255 / .05);
  --gs-shadow: rgb(0 0 0 / .55);
  --gs-text-top: #ffffff;
  --gs-text-bot: #a1a1aa;
  --gs-num-top: #c4c4cc;
  --gs-num-bot: #7c7c86;
  --gs-well-top: #0b0b0d;
  --gs-well-bot: #111114;
  --gs-well-shade: rgb(0 0 0 / .6);
  --gs-plastic: #34382f;
  --gs-plastic-edge: rgb(255 255 255 / .1);
  --gs-sheen: .14;
  --gs-phosphor: #c4ffae;
  --gs-glow: #86f765;
  --gs-ink-top: #effff0;
  --gs-ink-bot: #8fe876;
  --gs-shimmer: rgb(255 255 255 / .16);
  --gs-shimmer-tint: rgb(134 247 101 / .1);
  --gs-seen: .8;
}
[data-glow-star] {
  --gs-f: max(var(--gs-e, 0), var(--gs-h));
  background:
    linear-gradient(180deg, var(--gs-top), var(--gs-mid) 45%, var(--gs-bot)) padding-box,
    linear-gradient(180deg, var(--gs-edge-top), var(--gs-edge-bot)) border-box;
  box-shadow: inset 0 1px 0 var(--gs-hi), 0 1px 1px rgb(0 0 0 / .04), 0 2px 5px -3px var(--gs-shadow);
  transition: box-shadow .4s ease, --gs-h .6s cubic-bezier(.2, .8, .2, 1);
}
[data-glow-star][aria-pressed="true"] { --gs-h: 1; }
[data-glow-star]:hover {
  box-shadow: inset 0 1px 0 var(--gs-hi), 0 1px 1px rgb(0 0 0 / .04), 0 6px 12px -7px var(--gs-shadow);
}
[data-glow-star]:focus-visible {
  box-shadow: inset 0 1px 0 var(--gs-hi), 0 0 0 3px color-mix(in oklab, var(--gs-glow), transparent 60%);
}
[data-glow-star] .gs-rim {
  position: absolute;
  inset: -1px;
  border-radius: inherit;
  padding: 1px;
  pointer-events: none;
  -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
  -webkit-mask-composite: xor;
  mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0);
  opacity: var(--gs-li, 0);
  background: radial-gradient(150px 70px at var(--gs-lx, 50%) var(--gs-ly, 50%), var(--gs-edge-lit), transparent 70%);
}
[data-glow-star] .gs-shimmer {
  background: linear-gradient(105deg,
    transparent 30%,
    var(--gs-shimmer-tint) 42%,
    var(--gs-shimmer) 50%,
    var(--gs-shimmer-tint) 58%,
    transparent 70%);
}
[data-glow-star] .gs-face {
  fill: color-mix(in oklab, var(--gs-phosphor) calc(var(--gs-f) * 100%), var(--gs-plastic));
  stroke: color-mix(in oklab, var(--gs-glow) calc(var(--gs-f) * 85%), var(--gs-plastic-edge));
}
[data-glow-star] .gs-sheen { opacity: var(--gs-sheen); }
[data-glow-star] .gs-text {
  background-image: linear-gradient(180deg, var(--gs-t1) 12%, var(--gs-t2) 88%);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}
[data-glow-star] .gs-label { --gs-t1: var(--gs-text-top); --gs-t2: var(--gs-text-bot); }
[data-glow-star] .gs-well {
  background: linear-gradient(180deg, var(--gs-well-top), var(--gs-well-bot));
  box-shadow: inset 0 1px 2px var(--gs-well-shade), inset 0 0 0 1px color-mix(in oklab, var(--gs-well-shade), transparent 55%), 0 1px 0 var(--gs-hi);
}
[data-glow-star] .gs-digits {
  --gs-t1: var(--gs-num-top);
  --gs-t2: var(--gs-num-bot);
  transition: --gs-t1 .6s ease, --gs-t2 .6s ease;
  -webkit-mask: linear-gradient(transparent, #000 28%, #000 72%, transparent);
  mask: linear-gradient(transparent, #000 28%, #000 72%, transparent);
}
[data-glow-star][aria-pressed="true"] .gs-digits {
  --gs-t1: var(--gs-ink-top);
  --gs-t2: var(--gs-ink-bot);
}
@media (prefers-reduced-motion: reduce) {
  [data-glow-star], [data-glow-star] .gs-digits { transition: none; }
}
`

const GlowStarButton = forwardRef<HTMLButtonElement, GlowStarButtonProps>(
  (
    {
      children = "Star on GitHub",
      count,
      starred: starredProp,
      defaultStarred = false,
      onStarredChange,
      variant,
      onClick,
      chargeRadius = 160,
      className,
      style,
      ...props
    },
    ref
  ) => {
    const reduce = useReducedMotion() ?? false
    const [starredState, setStarredState] = useState(defaultStarred)
    const starred = starredProp ?? starredState
    const shown = count === undefined ? undefined : count + (starred ? 1 : 0)
    const [direction, setDirection] = useState(1)

    const buttonRef = useRef<HTMLButtonElement | null>(null)
    const starRef = useRef<SVGSVGElement>(null)
    const setRefs = useCallback(
      (node: HTMLButtonElement | null) => {
        buttonRef.current = node
        if (typeof ref === "function") ref(node)
        else if (ref) ref.current = node
      },
      [ref]
    )

    // Everything that moves lives in refs and motion values, so the frame loop never re-renders.
    const sim = useRef({
      charge: 0.06,
      hover: false,
      pointer: { x: -1e4, y: -1e4 },
      moved: false,
      drainUntil: 0,
      seen: 0.6,
      li: 0,
      lx: 0,
      ly: 0,
    })

    const charge = useMotionValue(0)
    const rimLight = useMotionValue(0)
    const rimX = useMotionValue("50%")
    const rimY = useMotionValue("50%")
    const starScale = useMotionValue(1)
    const shimmerX = useMotionValue("-110%")
    const shimmerOpacity = useMotionValue(0)

    // How much of the charge shows in this theme, read from the palette.
    const readTheme = useCallback(() => {
      const el = buttonRef.current
      if (!el) return
      const v = parseFloat(getComputedStyle(el).getPropertyValue("--gs-seen"))
      if (!Number.isNaN(v)) sim.current.seen = v
    }, [])
    useEffect(readTheme, [readTheme, variant])

    useEffect(() => {
      const onMove = (e: PointerEvent) => {
        sim.current.pointer = { x: e.clientX, y: e.clientY }
        sim.current.moved = true
      }
      window.addEventListener("pointermove", onMove, { passive: true })
      return () => window.removeEventListener("pointermove", onMove)
    }, [])

    const write = (mv: MotionValue<number>, v: number) => {
      if (Math.abs(mv.get() - v) > 0.0015 || (v === 0 && mv.get() !== 0))
        mv.set(v)
    }

    useAnimationFrame((_, delta) => {
      const s = sim.current
      const dt = Math.min(0.05, delta / 1000)
      const now = performance.now() / 1000

      // The lamp, and the soft light on the border. Only measured while the pointer is around.
      let lamp = 0
      const btn = buttonRef.current
      const star = starRef.current
      if (btn && star && (s.moved || s.hover || s.li > 0)) {
        s.moved = false
        if (s.hover) {
          const r = star.getBoundingClientRect()
          const dist = Math.hypot(
            s.pointer.x - (r.left + r.width / 2),
            s.pointer.y - (r.top + r.height / 2)
          )
          lamp = clamp01(1 - dist / chargeRadius)
        }
        const b = btn.getBoundingClientRect()
        const px = s.pointer.x - b.left
        const py = s.pointer.y - b.top
        const out = Math.max(0, -px, px - b.width, -py, py - b.height)
        const want = clamp01(1 - out / 60)
        const kp = 1 - Math.exp(-dt / 0.14)
        const ki = 1 - Math.exp(-dt / (want > s.li ? 0.22 : 0.4))
        s.lx += (px - s.lx) * kp
        s.ly += (py - s.ly) * kp
        s.li += (want - s.li) * ki
        if (s.li < 0.002) s.li = 0
        if (s.li > 0) {
          rimX.set(`${s.lx.toFixed(1)}px`)
          rimY.set(`${s.ly.toFixed(1)}px`)
        }
        write(rimLight, s.li)
      }

      // Charging, and the afterglow.
      if (lamp > 0) {
        s.charge += lamp * (1 - s.charge) * (dt / 0.5)
      } else {
        const k = now < s.drainUntil ? 7 : 0.5
        s.charge -= k * s.charge * s.charge * dt
      }
      s.charge = clamp01(Math.max(s.charge, 0.04))
      write(charge, s.charge * s.seen)
    })

    const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
      onClick?.(event)
      if (event.defaultPrevented) return
      const next = !starred
      setDirection(next ? 1 : -1)
      if (starredProp === undefined) setStarredState(next)
      onStarredChange?.(next)

      if (reduce) return
      if (next) {
        readTheme()
        // The star lights up with a small press and release.
        animate(starScale, [1, 0.86, 1.12, 1], {
          duration: 0.6,
          times: [0, 0.18, 0.5, 1],
          ease: [
            [0.4, 0, 0.9, 0.6],
            [0.2, 0.9, 0.3, 1],
            [0.5, 0, 0.3, 1],
          ],
        })
        // One shimmer across the whole button.
        shimmerX.set("-110%")
        animate(shimmerX, "110%", { duration: 0.85, ease: [0.45, 0, 0.2, 1] })
        animate(shimmerOpacity, [0, 1, 1, 0], {
          duration: 0.85,
          times: [0, 0.15, 0.75, 1],
        })
      } else {
        sim.current.drainUntil = performance.now() / 1000 + 0.6
        animate(starScale, [1, 0.9, 1], {
          duration: 0.4,
          ease: [0.4, 0, 0.2, 1],
        })
      }
    }

    const digits =
      shown === undefined ? null : shown.toLocaleString("en-US").split("")

    return (
      <motion.button
        ref={setRefs}
        type="button"
        data-glow-star=""
        data-variant={variant}
        aria-pressed={starred}
        aria-label={
          digits === null
            ? undefined
            : `${typeof children === "string" ? children : "Star"}, ${digits.join("")} stars`
        }
        onPointerEnter={() => {
          sim.current.hover = true
          readTheme()
        }}
        onPointerLeave={() => {
          sim.current.hover = false
        }}
        onClick={handleClick}
        whileHover={reduce ? undefined : { y: -1 }}
        whileTap={reduce ? undefined : { y: 0, scale: 0.97 }}
        transition={{ type: "spring", stiffness: 420, damping: 30, mass: 0.8 }}
        className={cn(
          "relative isolate inline-flex h-[38px] cursor-pointer select-none items-center gap-[9px] whitespace-nowrap rounded-full border border-transparent pl-[12px] text-[14px] font-medium leading-none tracking-[-0.02em] outline-none [-webkit-tap-highlight-color:transparent]",
          digits === null ? "pr-[14px]" : "pr-[4px]",
          className
        )}
        style={
          {
            ...style,
            "--gs-e": charge,
            "--gs-li": rimLight,
            "--gs-lx": rimX,
            "--gs-ly": rimY,
          } as HTMLMotionProps<"button">["style"]
        }
        {...props}
      >
        <style href="fancy-glow-star-button" precedence="default">
          {STYLES}
        </style>

        {/* The soft light on the border that follows the pointer. */}
        <span aria-hidden className="gs-rim z-20" />

        {/* The shimmer, clipped to the button. */}
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 z-30 overflow-hidden rounded-[inherit]"
        >
          <motion.span
            className="gs-shimmer absolute inset-y-0 left-0 w-full will-change-transform"
            style={{ x: shimmerX, opacity: shimmerOpacity }}
          />
        </span>

        {/* The star: the plastic face, and a sheen from the room light. */}
        <motion.svg
          ref={starRef}
          aria-hidden
          viewBox="0 0 24 24"
          className="relative z-20 size-[18px] flex-none overflow-visible"
          style={{ scale: starScale }}
        >
          <defs>
            <linearGradient
              id="gs-sheen-gradient"
              x1="0"
              y1="0"
              x2="0.25"
              y2="1"
            >
              <stop offset="0" stopColor="#fff" stopOpacity="1" />
              <stop offset="0.6" stopColor="#fff" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path
            d={STAR}
            className="gs-face"
            strokeWidth={0.9}
            strokeLinejoin="round"
          />
          <path
            d={STAR}
            className="gs-sheen"
            fill="url(#gs-sheen-gradient)"
            transform="translate(12 12.9) scale(.78) translate(-12 -12.9)"
          />
        </motion.svg>

        <span className="gs-text gs-label relative z-20 -my-[0.16em] inline-block py-[0.16em]">
          {children}
        </span>

        {/* The count, in a recessed window like the wheels of a counter. */}
        {digits !== null && (
          <span
            aria-hidden
            className="gs-well relative z-20 ml-[3px] inline-flex h-7 items-center rounded-full px-[11px] font-mono text-[12px] font-medium tabular-nums tracking-[-0.01em]"
          >
            <span className="gs-digits inline-flex h-[26px] overflow-hidden leading-[26px]">
              <AnimatePresence
                mode="popLayout"
                initial={false}
                custom={direction}
              >
                {digits.map((ch, i) => {
                  const delay = reduce ? 0 : (digits.length - 1 - i) * 0.05
                  return (
                    <motion.span
                      key={`${digits.length - i}:${ch}`}
                      custom={direction}
                      className={cn(
                        "gs-text inline-block will-change-transform",
                        ch === "," && "-mx-[0.12em]"
                      )}
                      variants={{
                        enter: (d: number) => ({
                          y: reduce ? "0%" : `${d * 70}%`,
                          opacity: 0,
                        }),
                        center: { y: "0%", opacity: 1 },
                        exit: (d: number) => ({
                          y: reduce ? "0%" : `${-d * 70}%`,
                          opacity: 0,
                        }),
                      }}
                      initial="enter"
                      animate="center"
                      exit="exit"
                      transition={{
                        y: {
                          type: "spring",
                          stiffness: 210,
                          damping: 24,
                          delay,
                        },
                        opacity: { duration: 0.28, ease: "easeOut", delay },
                      }}
                    >
                      {ch}
                    </motion.span>
                  )
                })}
              </AnimatePresence>
            </span>
          </span>
        )}
      </motion.button>
    )
  }
)

GlowStarButton.displayName = "GlowStarButton"

export default GlowStarButton
