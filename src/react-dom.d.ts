declare module 'react-dom' {
  import type { ReactElement } from 'react'
  export function render(element: ReactElement, container: HTMLElement): void
}
