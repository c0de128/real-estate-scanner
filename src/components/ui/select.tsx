"use client"

import * as React from "react"
import { cn } from "@/lib/utils"
import { ChevronDownIcon } from "lucide-react"

// ── Context ──────────────────────────────────────────────────────────

interface SelectContextValue {
  value: string
  onValueChange: (value: string) => void
}

const SelectContext = React.createContext<SelectContextValue>({
  value: "",
  onValueChange: () => {},
})

// ── Root ─────────────────────────────────────────────────────────────

function Select({
  value,
  onValueChange,
  children,
}: {
  value: string
  onValueChange: (value: string) => void
  children: React.ReactNode
}) {
  return (
    <SelectContext.Provider value={{ value, onValueChange }}>
      <div className="relative inline-block">{children}</div>
    </SelectContext.Provider>
  )
}

// ── Trigger ──────────────────────────────────────────────────────────

function SelectTrigger({
  className,
  children,
}: {
  className?: string
  children: React.ReactNode
}) {
  const { value, onValueChange } = React.useContext(SelectContext)
  const selectRef = React.useRef<HTMLSelectElement>(null)
  const [options, setOptions] = React.useState<{ value: string; label: string }[]>([])

  // Collect options from SelectContent children via a callback
  const registerOptions = React.useCallback(
    (opts: { value: string; label: string }[]) => setOptions(opts),
    []
  )

  return (
    <OptionsContext.Provider value={registerOptions}>
      <div className={cn("relative", className)}>
        <select
          ref={selectRef}
          value={value}
          onChange={(e) => onValueChange(e.target.value)}
          className={cn(
            "h-8 w-full appearance-none rounded-lg border border-input bg-transparent py-1 pr-8 pl-2.5 text-sm transition-colors outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30 dark:hover:bg-input/50",
            className
          )}
        >
          {options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <ChevronDownIcon className="pointer-events-none absolute right-2 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      </div>
      {/* Render children invisibly to collect options */}
      <div className="hidden">{children}</div>
    </OptionsContext.Provider>
  )
}

// ── Options collection context ───────────────────────────────────────

const OptionsContext = React.createContext<
  (opts: { value: string; label: string }[]) => void
>(() => {})

// ── Value (display placeholder — handled natively) ───────────────────

// eslint-disable-next-line @typescript-eslint/no-unused-vars
function SelectValue({ placeholder }: { placeholder?: string }) {
  return null
}

// ── Content ──────────────────────────────────────────────────────────

function SelectContent({ children }: { children: React.ReactNode }) {
  const register = React.useContext(OptionsContext)

  // Extract option data from children
  React.useEffect(() => {
    const opts: { value: string; label: string }[] = []
    React.Children.forEach(children, (child) => {
      if (React.isValidElement<SelectItemProps>(child) && child.props.value !== undefined) {
        const label =
          typeof child.props.children === "string"
            ? child.props.children
            : String(child.props.children ?? child.props.value)
        opts.push({ value: child.props.value, label })
      }
    })
    register(opts)
  }, [children, register])

  return null
}

// ── Item ─────────────────────────────────────────────────────────────

interface SelectItemProps {
  value: string
  children?: React.ReactNode
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
function SelectItem(props: SelectItemProps) {
  // Rendered only to provide data to SelectContent
  return null
}

// ── Exports ──────────────────────────────────────────────────────────

export {
  Select,
  SelectContent,
  SelectTrigger,
  SelectValue,
  SelectItem,
}
