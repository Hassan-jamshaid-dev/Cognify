import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { forwardRef, type ButtonHTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

const buttonVariants = cva(
  [
    'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-semibold',
    'transition-[color,background-color,border-color,box-shadow,opacity] duration-200',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric/50 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas',
    'disabled:pointer-events-none disabled:opacity-50',
  ].join(' '),
  {
    variants: {
      variant: {
        primary: 'bg-navy text-white hover:bg-navy-dark active:bg-[#071428]',
        yellow: 'bg-bolt text-navy hover:bg-[#f0b42e] active:bg-[#e5a820]',
        outline: 'border border-line bg-white text-ink hover:border-electric/30 hover:bg-mist active:bg-[#dce7ff]',
        ghost: 'text-ink hover:bg-mist active:bg-[#dce7ff]',
        subtle: 'bg-mist text-electric hover:bg-[#dce7ff] active:bg-[#cfdfff]',
      },
      size: {
        md: 'h-11 min-h-11 px-5',
        sm: 'h-10 min-h-10 px-3.5',
        lg: 'h-12 min-h-12 px-6 text-base',
        icon: 'h-11 w-11 min-h-11 min-w-11',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  },
)

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant, size, asChild = false, type = 'button', ...props },
  ref,
) {
  const Comp = asChild ? Slot : 'button'
  return <Comp ref={ref} type={asChild ? undefined : type} className={cn(buttonVariants({ variant, size }), className)} {...props} />
})
