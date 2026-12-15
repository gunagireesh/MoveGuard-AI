import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Link } from 'react-router-dom'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'

interface BaseProps {
  variant?: Variant
  icon?: ReactNode
  children: ReactNode
}

type ButtonProps = BaseProps & ButtonHTMLAttributes<HTMLButtonElement> & { to?: undefined }
type LinkButtonProps = BaseProps & { to: string; className?: string }

export default function Button(props: ButtonProps | LinkButtonProps) {
  const { variant = 'primary', icon, children } = props
  const className = `btn btn--${variant} ${props.className ?? ''}`.trim()

  if (props.to !== undefined) {
    return (
      <Link to={props.to} className={className}>
        {icon}
        <span>{children}</span>
      </Link>
    )
  }

  const { variant: _v, icon: _i, children: _c, className: _cn, to: _t, ...rest } = props
  return (
    <button type="button" {...rest} className={className}>
      {icon}
      <span>{children}</span>
    </button>
  )
}
