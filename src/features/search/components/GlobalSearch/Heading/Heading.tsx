interface HeadingProps {
  children: React.ReactNode
}

export function Heading({ children }: HeadingProps) {
  return <div className="flex items-center gap-2 px-4 pt-2 pb-1 text-[11px] font-medium text-ink3">{children}</div>
}
