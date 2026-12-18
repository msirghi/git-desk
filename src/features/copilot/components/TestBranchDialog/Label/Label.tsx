interface LabelProps {
  htmlFor?: string
  children: React.ReactNode
}

export const Label = ({ htmlFor, children }: LabelProps) => (
  <label htmlFor={htmlFor} className="mt-3 block text-[12px] text-ink3">
    {children}
  </label>
)
