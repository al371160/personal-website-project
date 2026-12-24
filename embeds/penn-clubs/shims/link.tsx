import { Children, cloneElement, isValidElement, ReactNode } from 'react'

type Props = {
  href: any
  as?: string
  children?: ReactNode
  legacyBehavior?: boolean
  passHref?: boolean
  [key: string]: any
}

// entry.tsx stops the clicks, since the demo has nowhere else to go
export default function Link({
  href,
  as,
  children,
  legacyBehavior,
  passHref,
  shallow,
  replace,
  scroll,
  prefetch,
  ...rest
}: Props) {
  const url = as || (typeof href === 'string' ? href : href?.pathname) || '#'
  if (legacyBehavior) {
    const child = Children.only(children)
    return isValidElement(child) ? cloneElement(child as any, { href: url }) : <a href={url}>{child}</a>
  }
  return <a href={url} {...rest}>{children}</a>
}
