import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  Check,
  Cloud,
  Copy,
  KeyRound,
  LockKeyhole,
  RefreshCw,
  ScanLine,
  ShieldCheck,
  Smartphone,
  Unlink,
  Trash2,
} from 'lucide-react'
import { Sheet, Field, useWay } from './ui'
import { Scan } from './Scan'
import { dates, money, sum, modes, value, type Trip } from './model'
import { equal, type Choice } from './reconcile'

function Pairing({ code, hide }: { code: string; hide: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [status, setStatus] = useState('')
  useEffect(() => {
    let done = false
    import('qrcode')
      .then((lib) => {
        if (!done)
          return lib.default.toCanvas(canvas.current, code, {
            scale: 6,
            margin: 4,
            errorCorrectionLevel: 'M',
            color: { dark: '#123e38' },
          })
      })
      .catch(() => setStatus('无法显示二维码，仍可复制同步码。'))
    const protect = () => {
      if (document.hidden) hide()
    }
    const timeout = window.setTimeout(hide, 120000)
    document.addEventListener('visibilitychange', protect)
    return () => {
      done = true
      window.clearTimeout(timeout)
      document.removeEventListener('visibilitychange', protect)
    }
  }, [code, hide])
  return (
    <section className="cloud-code">
      <strong>仅在自己的设备间使用</strong>
      <small>另一台设备打开「私人云同步」，选择「已有同步码」后扫码或粘贴。</small>
      <canvas ref={canvas} aria-label="私人同步二维码" />
      <code>{code}</code>
      <div className="pair">
        <button className="secondary" onClick={hide}>
          隐藏同步码
        </button>
        <button
          className="primary"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(code)
              setStatus('已复制，请在可信设备上粘贴。')
            } catch {
              setStatus('请长按上方同步码复制。')
            }
          }}
        >
          <Copy size={16} />
          复制同步码
        </button>
      </div>
      {status && <small role="status">{status}</small>}
      <div className="notice">
        <KeyRound size={17} />
        同步码就是密钥。持有它的人可以读写或删除整本云端账本。请存入密码管理器，丢失后无法找回。
      </div>
    </section>
  )
}

function difference(trip: Trip | undefined, other: Trip | undefined) {
  if (!trip) return '已删除这趟旅程'
  const findChanges = <T extends { id: string }>(rows: T[], original: T[] = []) => {
    const index = new Map(original.map((row) => [row.id, row]))
    return rows.filter((row) => !equal(row, index.get(row.id)))
  }
  const expenses = findChanges(trip.expenses, other?.expenses)
  const plans = findChanges(trip.plans, other?.plans)
  const pack = findChanges(trip.pack, other?.pack)
  const changes = [
    ...expenses
      .slice(0, 3)
      .map(
        (e) =>
          e.title +
          ' ' +
          (e.kind === 'pending' ? '待补' : money(value(e))) +
          (e.note ? ' · ' + e.note.slice(0, 30) : ''),
      ),
    ...plans
      .slice(0, 2)
      .map(
        (p) =>
          p.title +
          ' ' +
          (p.time || p.period || '') +
          (p.done ? ' 已完成' : '') +
          (p.note ? ' · ' + p.note.slice(0, 30) : ''),
      ),
    ...pack.slice(0, 2).map((p) => p.title + (p.done ? ' 已备好' : ' 未备好')),
    trip.memo !== other?.memo && trip.memo ? '随记 ' + trip.memo.slice(0, 42) : '',
    trip.budget !== other?.budget ? '预算 ' + money(trip.budget) : '',
    trip.mode !== other?.mode || trip.people !== other.people
      ? modes[trip.mode] + ' ' + trip.people + ' 人'
      : '',
    trip.currency !== other?.currency || trip.rate !== other.rate
      ? trip.currency + ' × ' + trip.rate
      : '',
  ].filter(Boolean)
  return [
    trip.name,
    dates(trip),
    trip.expenses.length + ' 笔 · ' + money(sum(trip.expenses)),
    ...changes,
  ]
    .filter(Boolean)
    .join(' / ')
}

function Conflicts() {
  const { cloud } = useWay()
  const [choices, setChoices] = useState(new Map<string, Choice>())
  const items = cloud.review!.items
  return (
    <div className="cloud-review">
      <strong>两台设备的修改发生冲突</strong>
      <small>
        以下旅程暂未合并。请为每趟选择整份记录，保留两份会单独建立本机副本，统计也会包含两份。
      </small>
      {items.map(({ id, local, remote }) => (
        <div key={id}>
          {(['local', 'remote', 'both'] as const).map((choice) =>
            choice === 'both' && (!local || !remote) ? null : (
              <button
                type="button"
                key={choice}
                disabled={cloud.running}
                aria-pressed={choices.get(id) === choice}
                onClick={() => setChoices(new Map(choices).set(id, choice))}
              >
                {choice === 'both' ? '保留两份' : choice === 'local' ? '采用本机版本' : '采用云端版本'}
                {choices.get(id) === choice && <Check size={15} />}
                {choice !== 'both' && (
                  <small>
                    {choice === 'local' ? difference(local, remote) : difference(remote, local)}
                  </small>
                )}
              </button>
            ),
          )}
        </div>
      ))}
      <button
        className="primary"
        disabled={cloud.running || items.some((i) => !choices.has(i.id))}
        onClick={() => {
          if (window.confirm('按所选版本同步到所有设备？未选中的版本可能被覆盖。'))
            void cloud.run('manual', '', choices)
        }}
      >
        确认选择并同步
      </button>
    </div>
  )
}

export function CloudSheet() {
  const { book, cloud, show } = useWay()
  const { link, ready, running, problem, review, run, label } = cloud
  const [joining, join] = useState(false)
  const [scan, scanNow] = useState(false)
  const [raw, fill] = useState('')
  const [visible, reveal] = useState(false)
  const [confirm, setConfirm] = useState<'disconnect' | 'erase'>()
  const hide = useCallback(() => reveal(false), [])
  useEffect(() => {
    hide()
    setConfirm(undefined)
  }, [link?.code, hide])
  const pair = useCallback((value: string) => {
    fill(value)
    scanNow(false)
  }, [])
  const personal = book.trips.filter((t) => !t.demo)
  const note =
    personal.length + ' 趟旅行 · ' + personal.reduce((a, t) => a + t.expenses.length, 0) + ' 笔账目'
  if (scan && !link) return <Scan pair={pair} back={() => scanNow(false)} />
  return (
    <Sheet
      title="私人云同步"
      close={() => {
        if (!running) show(null)
      }}
    >
      <div className="form-pad cloud-panel">
        <div className="cloud-hero">
          <div>
            <LockKeyhole size={13} /> WAYBOOK &nbsp; / &nbsp; PRIVATE SYNC
          </div>
          <strong>
            {link ? (link.creating ? '正在建立连接' : '私人账本已连接') : '自己的设备，同一本账'}
          </strong>
          <span>
            <Smartphone size={15} /> 本机 · {note}
          </span>
        </div>
        {problem && (
          <div className="field-error" role="alert">
            {problem}
          </div>
        )}
        {running && (
          <div className="cloud-progress" role="status">
            <RefreshCw size={16} />
            正在同步，请稍候…
          </div>
        )}
        {!link ? (
          <>
            <div className="cloud-copy">
              <strong>
                <ShieldCheck size={18} /> 在本机加密，再上传
              </strong>
              <p>同步个人旅程、账目、行程、清单与封面照片。示例、历史版本和外观偏好留在本机。</p>
              <p>每人单独创建一份账本。同步码是连接新设备的唯一凭证，请妥善保管。</p>
            </div>
            {joining ? (
              <>
                <Field label="另一台设备的同步码">
                  <input
                    autoCapitalize="none"
                    autoComplete="off"
                    spellCheck={false}
                    type="password"
                    value={raw}
                    placeholder="粘贴以 wb1. 开头的同步码"
                    maxLength={100}
                    onChange={(e) => fill(e.target.value)}
                  />
                </Field>
                <button className="secondary" disabled={running} onClick={() => scanNow(true)}>
                  <ScanLine size={18} />
                  扫描同步码
                </button>
                <div className="notice">
                  连接后会将本机的 {personal.length}{' '}
                  趟个人旅行与云端合并，以后两边的修改和删除都会同步。请只连接自己的账本。
                </div>
                <button
                  className="primary"
                  disabled={!ready || running || !raw.trim()}
                  onClick={async () => {
                    if (await run('join', raw)) fill('')
                  }}
                >
                  连接并合并
                </button>
                <button
                  className="text-btn"
                  disabled={running}
                  onClick={() => {
                    join(false)
                    fill('')
                  }}
                >
                  <ArrowLeft size={15} /> 返回
                </button>
              </>
            ) : (
              <>
                <button
                  className="primary"
                  disabled={!ready || running}
                  onClick={() => void run('create')}
                >
                  <Cloud size={18} />
                  创建加密账本
                </button>
                <button className="secondary" disabled={!ready || running} onClick={() => join(true)}>
                  <KeyRound size={17} />
                  已有同步码
                </button>
                <small>仅在主动创建或连接后使用云服务。继续使用本机账本可直接关闭此页。</small>
              </>
            )}
          </>
        ) : (
          <>
            {!running && (
              <div className="inline green" role="status">
                <ShieldCheck size={18} />
                {label}
              </div>
            )}
            {review ? (
              <Conflicts key={review.revision + review.version} />
            ) : (
              <button className="primary" disabled={running} onClick={() => void run('manual')}>
                <RefreshCw size={17} />
                立即同步
              </button>
            )}
            {visible ? (
              <Pairing code={link.code} hide={hide} />
            ) : (
              <button className="secondary" disabled={running} onClick={() => reveal(true)}>
                <KeyRound size={17} />
                查看同步码
              </button>
            )}
            {!visible && (
              <small>请将同步码保存在密码管理器中。新设备需要它才能解密，服务端无法找回。</small>
            )}
            <div className="cloud-copy">
              <strong>自动同步已开启</strong>
              <p>
                打开应用、回到前台、保存后或重新联网时自动同步。离线时照常记账。修改和删除会同步到所有已连接的设备，请定期另存
                JSON 备份。
              </p>
            </div>
            {confirm ? (
              <section className="cloud-confirm" role="alert">
                <strong>{confirm === 'erase' ? '永久删除云端账本？' : '断开这台设备？'}</strong>
                <p>
                  {confirm === 'erase'
                    ? '云端数据将被删除，旧同步码失效。所有设备保留各自的本机记录，无法继续同步。'
                    : '保留本机和云端数据。请先保存同步码，再次连接需要它；重新连接时本机会与云端合并。'}
                </p>
                <div className="pair">
                  <button className="secondary" disabled={running} onClick={() => setConfirm(undefined)}>
                    取消
                  </button>
                  <button
                    className="secondary danger"
                    disabled={running}
                    onClick={async () => {
                      if (await run(confirm)) {
                        setConfirm(undefined)
                        hide()
                        join(false)
                      }
                    }}
                  >
                    {confirm === 'erase' ? '确认永久删除' : '确认断开'}
                  </button>
                </div>
              </section>
            ) : (
              <div className="cloud-admin">
                <button
                  disabled={running}
                  onClick={() => {
                    hide()
                    setConfirm('disconnect')
                  }}
                >
                  <Unlink size={15} />
                  断开本机
                </button>
                {link.snapshot && (
                  <button
                    className="danger"
                    disabled={running}
                    onClick={() => {
                      hide()
                      setConfirm('erase')
                    }}
                  >
                    <Trash2 size={15} />
                    删除云端账本
                  </button>
                )}
              </div>
            )}
          </>
        )}
        <details>
          <summary>同步范围与隐私</summary>
          <p>
            账本先在本机压缩，通过 AES-GCM 加密后存放在
            Netlify。服务会收到随机派生的访问凭证、密文、请求时间和网络地址，不接收同步码或明文账目。
          </p>
          <p>
            每本账加密后上限 4
            MiB。同步码和可读账目会保存在已连接的设备上，请为设备设置锁屏密码，勿在公用设备上连接。
          </p>
        </details>
      </div>
    </Sheet>
  )
}
