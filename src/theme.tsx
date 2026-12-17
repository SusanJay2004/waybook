import { useState } from 'react'
import { Sun, Moon, SunMoon } from 'lucide-react'

const options = [
  { id: 'light', label: '晴日', Icon: Sun },
  { id: 'dark', label: '夜航', Icon: Moon },
  { id: 'auto', label: '跟随系统', Icon: SunMoon },
] as const
type Mode = (typeof options)[number]['id']
const media = matchMedia('(prefers-color-scheme: dark)')
const key = 'waybook-appearance'
function read(): Mode {
  try {
    const saved = localStorage.getItem(key)
    return options.find((opt) => opt.id === saved)?.id || 'auto'
  } catch {
    return 'auto'
  }
}
function apply(mode: Mode) {
  const dark = mode === 'auto' ? media.matches : mode === 'dark'
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', dark ? '#101e20' : '#f8f7f2')
}
apply(read())
media.addEventListener('change', () => apply(read()))
window.addEventListener('storage', (e) => {
  if (e.key === key) apply(read())
})
export function ThemeSelect() {
  const [style, select] = useState(read)
  return (
    <div className="appearance">
      <div className="segments" role="group" aria-label="外观">
        {options.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            aria-pressed={style === id}
            onClick={() => {
              try {
                localStorage.setItem(key, id)
              } catch {
                /* Apply in-memory if preferences cannot be persisted. */
              }
              select(id)
              apply(id)
            }}
          >
            <Icon size={16} />
            {label}
          </button>
        ))}
      </div>
    </div>
  )
}
