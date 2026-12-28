import { useRef, useEffect, useState } from 'react'
import {
  Download,
  Upload,
  ScanLine,
  QrCode,
  History,
  Share,
  FileSpreadsheet,
  BookOpenText,
  Clipboard,
  Image,
  ChevronRight,
  CloudOff,
  Cloud,
  HardDrive,
  ArrowUpRight,
  PlusSquare,
  ShieldCheck,
  Settings,
  Check,
  ArrowLeft,
  PlaneTakeoff,
  Info,
  type LucideIcon,
} from 'lucide-react'
import { Sheet, Toggle, Empty, useWay } from './ui'
import { dates, today, sum, money, type Trip } from './model'
import { backup, readFile, postcard, memo, csv, download, sendFile, getFile } from './export'
import { mergeBooks, snapshots, type RecordState } from './store'
import { sample } from './demo'
import { ThemeSelect } from './theme'
import { version } from '../package.json'
import type { UpdateStatus } from './useOffline'

const updateLabel: Record<UpdateStatus, string> = {
  unsupported: '当前环境不支持自动更新',
  checking: '正在检查更新…',
  downloading: '正在准备离线资源…',
  current: '已开启自动更新',
  pending: '新版已就绪，关闭此页后自动切换',
  offline: '联网后自动检查更新',
  retry: '更新未完成，稍后自动重试',
}

export function MenuItem({
  icon: Icon,
  title,
  sub,
  action,
}: {
  icon: LucideIcon
  title: string
  sub?: string
  action: () => void
}) {
  return (
    <button className="menu-item" type="button" onClick={action}>
      <Icon size={21} />
      <div className="grow">
        <b>{title}</b>
        {sub && <small>{sub}</small>}
      </div>
      <ChevronRight size={17} />
    </button>
  )
}
const backupFile = (list: Trip[], name = '沿途') =>
  getFile(name + '-' + today() + '.json', backup(list), 'application/json')
export function SettingsSheet() {
  const { show, notify, book, ready, phase, commit, cloud } = useWay()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const file = async (f: File) => {
    setBusy(true)
    try {
      const items = await readFile(f)
      show({ type: 'import', items })
    } catch (x) {
      notify(x instanceof SyntaxError ? '文件格式不正确，请选沿途 JSON 备份' : (x as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const real = book.trips.filter((t) => !t.demo)
  return (
    <Sheet title="设置与数据">
      <div className="form-pad">
        <div className="status inline">
          <HardDrive size={23} />
          <div className="grow">
            <b>本机保存 · {real.length} 趟个人旅行</b>
            <small>{ready ? '离线资源已就绪' : '离线资源尚未就绪，请保持联网再试'}</small>
            <small className="update-status" role="status">
              v{version} · {updateLabel[phase]}
            </small>
          </div>
          {ready && <Check size={18} />}
        </div>
        <div className="menu">
          <MenuItem
            icon={Cloud}
            title="私人云同步"
            sub={cloud.label}
            action={() => show({ type: 'cloud' })}
          />
          <MenuItem
            icon={ScanLine}
            title="扫码接收"
            sub="从电脑或另一部手机离线转入"
            action={() => show({ type: 'scan' })}
          />
          <MenuItem
            icon={Upload}
            title={busy ? '正在检查文件…' : '导入备份'}
            sub="读取 JSON，合并前先预览"
            action={() => !busy && input.current?.click()}
          />
          <input
            type="file"
            ref={input}
            hidden
            aria-label="选择备份文件"
            onChange={(v) => {
              const f = v.target.files?.[0]
              v.target.value = ''
              if (f) file(f)
            }}
          />
          {book.trips.length > 0 && (
            <>
              <MenuItem
                icon={QrCode}
                title="出示传账码"
                sub="面对面传给自己的另一台设备"
                action={() => show({ type: 'transfer' })}
              />
              <MenuItem
                icon={Download}
                title="备份全部旅程"
                sub="JSON 文件，可存到 iCloud 云盘"
                action={() => download(backupFile(book.trips))}
              />
              <MenuItem
                icon={Share}
                title="导出当前旅程"
                sub="明信片、备忘录、CSV 或单趟备份"
                action={() => show({ type: 'export' })}
              />
            </>
          )}
          <MenuItem
            icon={History}
            title="恢复最近版本"
            sub="在本机保留最近 6 次修改前的记录"
            action={() => show({ type: 'history' })}
          />
        </div>
        <div className="notice">
          <ShieldCheck size={18} />
          <span>
            {cloud.link
              ? '已连接私人云端。修改和删除会同步到其他已连接的设备。'
              : '默认只保存在本机。请先添加到主屏幕，再从桌面打开并导入或连接云端。'}
            换手机、删应用或清理网站数据前请导出备份。备份含明文账目，请妥善保存。
          </span>
        </div>
        <ThemeSelect />
        <div className="menu">
          <MenuItem icon={PlusSquare} title="安装到 iPhone" action={() => show({ type: 'install' })} />
          {!book.trips.some((t) => t.id === 'example') && (
            <MenuItem
              icon={PlaneTakeoff}
              title="添加示例旅程"
              action={() =>
                commit(
                  { ...book, trips: [...book.trips, sample()], active: book.active || 'example' },
                  '已添加示例旅程',
                )
              }
            />
          )}
        </div>
        <details>
          <summary>
            <Info size={17} />
            记账小贴士
            <ChevronRight size={17} />
          </summary>
          <p>
            家庭模式默认把实付总额计入全家账。朋友模式选住宿时，输入整张订单的金额就能均分。如果已经拿到人均价，切换到「已是人均」。也可以选择「自定份额」。
          </p>
          <p>
            记账时点「更多」可标记垫付人。结清只清除待收待付，实际花费保持不变。不确定金额选「待补」，积分兑换或请客直接记
            0。
          </p>
          <p>
            费用可归到具体一天、「行前」或「全程」。联程票一次记入全程，避免重复入账。跨天住宿只需记一笔，行程会在入住期间每天显示。
          </p>
          <p>外币汇率手工填写，每笔单独保存。逐笔记现金消费时，换汇请选「不计入」。</p>
          <p>
            估算和均分均以分为精度，折成人民币时按原币总价与汇率计算后四舍五入。若有人承担尾差，请改用「自定份额」。
          </p>
        </details>
        <small className="version">沿途 · WAYBOOK　{version}　·　离线旅行账本</small>
      </div>
    </Sheet>
  )
}
export function InstallSheet() {
  return (
    <Sheet title="安装到 iPhone">
      <div className="form-pad install">
        <img src="./icon-180.png" alt="沿途" width={68} />
        <b>从主屏幕打开，路上没网也能记。</b>
        <div className="menu">
          <p>
            <ArrowUpRight />用 Safari 打开本页。
          </p>
          <p>
            <Share />
            点共享，或在页面菜单里选择「共享」。
          </p>
          <p>
            <PlusSquare />
            选择「添加到主屏幕」，如有「作为网页 App 打开」请启用，然后点「添加」。
          </p>
          <p>
            <CloudOff />
            从桌面打开「沿途」，联网等待设置中出现「离线资源已就绪」，再尝试断网打开。
          </p>
          <p>
            <Settings />
            有旧账时，从桌面版设置里选择「导入备份」。
          </p>
        </div>
        <div className="notice">浏览器与桌面版的数据可能分开保存，已有账目请先备份再安装。</div>
      </div>
    </Sheet>
  )
}
export function ImportSheet({ items }: { items: Trip[] }) {
  const { book, commit, setDay, go } = useWay()
  const [selected, select] = useState(() => new Set(items.map((i) => i.id)))
  const [copy, setCopy] = useState(false)
  const [first, setFirst] = useState('')
  const picked = items.filter((i) => selected.has(i.id))
  const dup = picked.filter((i) => book.trips.some((t) => t.id === i.id)).length
  const combined = mergeBooks(book, picked, copy)
  const count = combined.trips.length - book.trips.length
  return (
    <Sheet title="核对并导入">
      <div className="form-pad">
        <div className="notice">
          选择要导入的旅行，原账本保持不变。相同编号默认跳过，勾选「保留副本」可一起保存两个版本。
        </div>
        {items.map((t) => (
          <div key={t.id} className="import-item">
            <Toggle
              active={selected.has(t.id)}
              label={t.name}
              change={() => {
                const s = new Set(selected)
                if (s.has(t.id)) s.delete(t.id)
                else s.add(t.id)
                select(s)
              }}
            />
            <small>
              {dates(t)} · {t.expenses.length} 笔 · {money(sum(t.expenses))}
              {book.trips.some((i) => i.id === t.id) ? ' · 本机已有' : ''}
            </small>
            {t.memo && (
              <button
                type="button"
                className="muted"
                onClick={() => setFirst(first === t.id ? '' : t.id)}
              >
                {first === t.id ? t.memo : '查看旅程备注'}
              </button>
            )}
          </div>
        ))}
        {!!dup && (
          <Toggle
            label={'为 ' + dup + ' 趟重复旅程保留副本'}
            active={copy}
            change={() => setCopy(!copy)}
          />
        )}
        <button
          type="button"
          className="primary wide"
          disabled={!count}
          onClick={async () => {
            if (await commit(combined, '已导入 ' + count + ' 趟旅行')) {
              setDay('all')
              go('ledger')
            }
          }}
        >
          {count ? '确认导入 ' + count + ' 趟旅行' : '没有新旅程'}
        </button>
      </div>
    </Sheet>
  )
}
export function HistorySheet() {
  const { commit, go, setDay } = useWay()
  const [items, set] = useState<RecordState[]>()
  useEffect(() => {
    snapshots()
      .then(set)
      .catch(() => set([]))
  }, [])
  return (
    <Sheet title="最近版本">
      <div className="form-pad">
        <div className="notice">恢复时所有旅程都会回到该版本。当前版本也会自动保留在最近记录中。</div>
        {items?.map((item) => (
          <MenuItem
            key={item.version}
            icon={History}
            title={new Date(item.time).toLocaleString('zh-CN')}
            sub={
              item.action +
              ' · ' +
              item.book.trips.length +
              ' 趟 / ' +
              item.book.trips.reduce((s, t) => s + t.expenses.length, 0) +
              ' 笔'
            }
            action={async () => {
              if (confirm('确认恢复此版本的所有旅程？') && (await commit(item.book, '已恢复历史版本'))) {
                setDay('all')
                go('trips')
              }
            }}
          />
        ))}
        {items && !items.length && <Empty title="还没有旧版本" Icon={History} />}
      </div>
    </Sheet>
  )
}
export function ExportSheet() {
  const { t, notify } = useWay()
  const [text, setText] = useState('')
  const [img, setImg] = useState<{ file: File; url: string }>()
  const [busy, wait] = useState(false)
  useEffect(
    () => () => {
      if (img) URL.revokeObjectURL(img.url)
    },
    [img],
  )
  const back = () => {
    setText('')
    setImg(undefined)
  }
  const create = async () => {
    wait(true)
    try {
      const file = getFile(t.name + '-旅行明信片.png', await postcard(t), 'image/png')
      setImg({ file, url: URL.createObjectURL(file) })
    } catch {
      notify('封面暂时不可用，换一张封面后重试')
    } finally {
      wait(false)
    }
  }
  return (
    <Sheet
      title={img ? '旅行明信片' : text ? '备忘录预览' : '导出旅程'}
      action={
        img || text ? (
          <button className="circle" aria-label="返回导出" onClick={back}>
            <ArrowLeft size={17} />
          </button>
        ) : undefined
      }
    >
      <div className="form-pad">
        {img ? (
          <>
            <img src={img.url} className="preview" alt="旅行明信片预览" />
            <button className="primary wide" onClick={() => sendFile(img.file)}>
              <Share size={17} />
              分享或存储图片
            </button>
            <button onClick={() => download(img.file)}>直接下载</button>
          </>
        ) : text ? (
          <>
            <textarea
              className="memo-preview"
              aria-label="备忘录内容"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            <button
              className="primary wide"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(text)
                  notify('已复制，可以粘贴到备忘录')
                } catch {
                  notify('请长按上方内容，选择全部并复制')
                }
              }}
            >
              <Clipboard size={17} />
              复制全文
            </button>
            <button
              className="secondary"
              onClick={() => download(getFile(t.name + '.txt', text, 'text/plain;charset=utf-8'))}
            >
              下载 TXT
            </button>
          </>
        ) : (
          <>
            <h3>{t.name}</h3>
            <div className="menu">
              <MenuItem
                icon={Image}
                title={busy ? '正在绘制…' : '生成旅行明信片'}
                sub="封面、总额与分类，不含逐笔明细"
                action={() => !busy && create()}
              />
              <MenuItem
                icon={BookOpenText}
                title="整理成备忘录"
                sub="行程与账目按日排列，复制或导出 TXT"
                action={() => setText(memo(t))}
              />
              <MenuItem
                icon={FileSpreadsheet}
                title="下载 CSV 明细表"
                sub="含外币、均分和垫付，可用 Excel 打开"
                action={() => download(getFile(t.name + '.csv', csv(t), 'text/csv;charset=utf-8'))}
              />
              <MenuItem
                icon={Download}
                title="只备份这趟旅行"
                sub="导出可重新导入的 JSON 文件"
                action={() => download(backupFile([t], t.name))}
              />
            </div>
            <p className="explain">文件在本机生成。分享前请核对其中的金额、照片和备注。</p>
          </>
        )}
      </div>
    </Sheet>
  )
}
