// Ícones de traço único, desenhados em currentColor para acompanhar o papel de
// texto e continuar visíveis no alto contraste do Windows.
const PATHS = {
  home: 'M4 10.5 12 4l8 6.5V20h-5.5v-5.5h-5V20H4z',
  clients:
    'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm-6 9c.6-3.4 3-5.5 6-5.5s5.4 2.1 6 5.5M16 4.3a3.5 3.5 0 0 1 0 6.4m2.2 3.9c1.5.9 2.5 2.6 2.8 5.4',
  folder:
    'M3.5 6.5a1.5 1.5 0 0 1 1.5-1.5h4.6l2 2.2H19a1.5 1.5 0 0 1 1.5 1.5V18a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18z',
  mail: 'M4 6h16v12H4zm0 .5 8 6.5 8-6.5',
  import: 'M12 15V4m0 0-4 4m4-4 4 4M5 14v5h14v-5',
  backup:
    'M4 14.5h16V19H4zM6.5 14.5 8 5h8l1.5 9.5M8 17h.01M12 9v3m0 0-1.6-1.6M12 12l1.6-1.6',
  history: 'M4 12a8 8 0 1 0 2.4-5.7M4 4v3.5h3.5M12 8v4.5l3 2',
  logout:
    'M14 4h4.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H14M10 16l-4-4 4-4m-4 4h10',
  document: 'M7 3.5h7l4 4V20.5H7zM14 3.5V8h4M9.5 12.5h6m-6 3.5h6',
  alert: 'M12 4 3 20h18zm0 6v4.5m0 2.5v.01',
  check: 'm5 12.5 4.5 4.5L19 7.5',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Zm9 2-4-4',
  plus: 'M12 5v14M5 12h14',
  chevron: 'm9 5 7 7-7 7',
  back: 'm15 5-7 7 7 7',
  download: 'M12 4v11m0 0 4-4m-4 4-4-4M5 19h14',
  calendar: 'M5 6h14v14H5zM5 10h14M9 3.5V7m6-3.5V7',
  money:
    'M4 7h16v10H4zm8 7.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4ZM7 10v.01M17 14v.01',
} as const

export type IconName = keyof typeof PATHS

export function Icon({
  name,
  size = 18,
  className,
}: {
  name: IconName
  size?: number
  className?: string
}) {
  return (
    <svg
      className={`icon${className ? ` ${className}` : ''}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={PATHS[name]} />
    </svg>
  )
}
