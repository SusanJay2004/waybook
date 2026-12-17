import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  Check,
  ChevronRight,
  Compass,
  Heart,
  ImagePlus,
  MapPin,
  RotateCcw,
  Search,
  Shuffle,
  X,
} from 'lucide-react'
import {
  browseCovers,
  coverIds,
  coverName,
  coverPath,
  coverScene,
  defaultCover,
  destinationCount,
  groups,
  searchCovers,
  suggestCovers,
  type CoverId,
  type CoverGroup,
} from './covers'
import { cover, dates, span, type Trip } from './model'
import { scaleCover } from './export'
import { Sheet, useWay } from './ui'

type Props = {
  trip: Trip
  patch: (next: Partial<Trip>) => void
  loading: boolean
  setLoading: (busy: boolean) => void
}

const starsKey = 'waybook:cover-likes'
function readLikes(): CoverId[] {
  try {
    const ids = JSON.parse(localStorage.getItem(starsKey) || '[]')
    if (Array.isArray(ids)) return [...new Set<CoverId>(ids.filter((id) => coverIds.includes(id)))]
  } catch {
    // The gallery also works when preference storage is disabled.
  }
  return []
}
export function CoverPicker({ trip, patch, loading, setLoading }: Props) {
  const { notify } = useWay()
  const file = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const title = trip.photo
    ? '我的照片'
    : trip.cover === defaultCover
      ? '默认封面'
      : coverName(trip.cover)
  const hints = suggestCovers(trip.name)
  const useCover = (id: CoverId) => patch({ cover: id, photo: undefined })
  const pickPhoto = () => file.current?.click()
  return (
    <section className="cover-picker">
      <div className="inline spread">
        <b>旅行封面</b>
        <div className="inline cover-actions">
          {(trip.photo || trip.cover !== defaultCover) && (
            <button
              type="button"
              className="text-btn inline"
              disabled={loading}
              onClick={() => useCover(defaultCover)}
            >
              <RotateCcw size={14} />
              恢复默认
            </button>
          )}
          <button type="button" className="text-btn inline" disabled={loading} onClick={pickPhoto}>
            <ImagePlus size={17} />
            {loading ? '处理中…' : '选照片'}
          </button>
        </div>
      </div>
      <button
        type="button"
        aria-label="搜索封面"
        aria-haspopup="dialog"
        className="cover-current"
        disabled={loading}
        onClick={() => setOpen(true)}
      >
        <img src={cover(trip)} alt={title} />
        <span className="cover-caption">
          <span>
            <strong>{title}</strong>
            <span>{trip.photo ? '来自相册' : coverScene(trip.cover)}</span>
          </span>
          <span className="inline glass">
            <Search size={15} />
            搜索封面
          </span>
        </span>
      </button>
      {hints.length ? (
        <div className="cover-hints">
          <small>为你推荐</small>
          {hints.map((id) => (
            <button
              type="button"
              key={id}
              className="inline"
              disabled={loading}
              aria-pressed={!trip.photo && id === trip.cover}
              onClick={() => useCover(id)}
            >
              <img src={coverPath(id)} alt="" />
              {coverName(id)}
              {!trip.photo && id === trip.cover && <Check size={13} />}
            </button>
          ))}
        </div>
      ) : (
        <button
          type="button"
          className="inline cover-note"
          disabled={loading}
          onClick={() => setOpen(true)}
        >
          <Compass size={15} />
          浏览 {destinationCount} 个目的地与经典插画
          <ChevronRight size={14} />
        </button>
      )}
      <input
        ref={file}
        type="file"
        hidden
        aria-label="上传封面"
        accept="image/*"
        onChange={async (event) => {
          const f = event.target.files?.[0]
          event.target.value = ''
          if (!f) return
          setLoading(true)
          try {
            patch({ photo: await scaleCover(f) })
          } catch {
            notify('照片读取失败，请换一张 JPG 或 PNG')
          } finally {
            setLoading(false)
          }
        }}
      />
      {open &&
        createPortal(
          <Gallery trip={trip} close={() => setOpen(false)} apply={useCover} pickPhoto={pickPhoto} />,
          document.body,
        )}
    </section>
  )
}

type Selection = CoverId | 'photo'
function Gallery({
  trip,
  close,
  apply,
  pickPhoto,
}: {
  trip: Trip
  close: () => void
  apply: (id: CoverId) => void
  pickPhoto: () => void
}) {
  const [selection, select] = useState<Selection>(trip.photo ? 'photo' : trip.cover)
  const [query, search] = useState('')
  const [group, setGroup] = useState<CoverGroup>('全部')
  const [likes, setLikes] = useState(readLikes)
  const [temporary, setTemporary] = useState(false)
  const results = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [short, setShort] = useState(false)
  const searching = !!query.trim()
  // Keep these fixed while previewing so the grid never jumps under a finger.
  const [suggested] = useState(() => {
    const pinned = trip.photo || trip.cover === defaultCover ? [] : [trip.cover]
    return [...new Set([...pinned, ...suggestCovers(trip.name), ...browseCovers('全部', [])])]
  })
  const list = searching
    ? searchCovers(query)
    : group === '全部'
      ? suggested
      : browseCovers(group, likes)
  const selectedLiked = selection !== 'photo' && likes.includes(selection)
  const picture = selection === 'photo' ? trip.photo : coverPath(selection)
  const title = selection === 'photo' ? '我的照片' : coverName(selection) + ' · ' + coverScene(selection)
  const length = span(trip.start, trip.end) + 1
  const name = trip.name.trim() || '我的旅程'
  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return
    // A phone keyboard can cover most of the grid in standalone mode.
    const measure = () => setShort(viewport.height < window.innerHeight * 0.76)
    measure()
    viewport.addEventListener('resize', measure)
    return () => viewport.removeEventListener('resize', measure)
  }, [])
  useEffect(() => {
    if (results.current) results.current.scrollTop = 0
  }, [group, query])
  function choose(id: CoverId) {
    input.current?.blur()
    select(id)
  }
  function toggle(id: CoverId) {
    const next = likes.includes(id) ? likes.filter((k) => k !== id) : [id, ...likes]
    setLikes(next)
    try {
      localStorage.setItem(starsKey, JSON.stringify(next))
      setTemporary(false)
    } catch {
      setTemporary(true)
    }
  }
  function shuffle() {
    const pool = list.filter((k) => k !== selection)
    if (pool.length) choose(pool[Math.floor(Math.random() * pool.length)])
  }
  function clear() {
    search('')
    setGroup('全部')
    input.current?.blur()
  }
  return (
    <Sheet
      title="选择封面"
      className={'atlas' + (short ? ' typing' : '')}
      close={close}
      action={
        <button
          type="button"
          className="atlas-apply"
          onClick={() => {
            if (selection !== 'photo' && (trip.photo || selection !== trip.cover)) apply(selection)
            close()
          }}
        >
          使用
        </button>
      }
    >
      <div className="atlas-tools">
        <div
          className={'art atlas-preview' + (selection === 'photo' ? ' custom-cover' : '')}
          style={{ backgroundImage: 'url("' + picture + '")' }}
        >
          <div className="art-title">
            <span className={name.length > 10 ? 'long-name' : ''}>{name}</span>
          </div>
          {length > 0 && length <= 366 && (
            <div className="art-info">
              {dates(trip)}
              <em>·</em>
              {length} 天{length > 1 ? ' ' + (length - 1) + ' 晚' : ''}
            </div>
          )}
          <div className="inline spread atlas-overlay">
            <span className="glass atlas-location" aria-live="polite">
              <MapPin size={13} />
              <span>{title}</span>
            </span>
            <div className="inline">
              {selection !== 'photo' && selection !== defaultCover && (
                <button
                  type="button"
                  className="glass"
                  aria-label={selectedLiked ? '取消收藏当前封面' : '收藏当前封面'}
                  aria-pressed={selectedLiked}
                  onClick={() => toggle(selection)}
                >
                  <Heart size={16} fill={selectedLiked ? 'currentColor' : 'none'} />
                </button>
              )}
              {list.length > 1 && (
                <button type="button" className="glass" onClick={shuffle} aria-label="随机换一张">
                  <Shuffle size={15} />
                </button>
              )}
            </div>
          </div>
        </div>
        <div className="atlas-search">
          <Search size={18} />
          <input
            type="search"
            ref={input}
            value={query}
            onChange={(e) => search(e.target.value)}
            inputMode="search"
            enterKeyHint="search"
            autoCapitalize="none"
            autoCorrect="off"
            autoComplete="off"
            spellCheck={false}
            maxLength={64}
            aria-label="搜索国家、城市或地标"
            placeholder="搜国家、城市或地标，支持拼音"
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return
              if (e.key === 'Enter') e.currentTarget.blur()
              if (e.key === 'Escape' && query) {
                e.preventDefault()
                clear()
              }
            }}
          />
          {!!query && (
            <button type="button" aria-label="清空搜索" onClick={clear}>
              <X size={15} />
            </button>
          )}
        </div>
        {searching ? (
          <div className="inline spread atlas-status">
            <small aria-live="polite">全部地区 · 找到 {list.length} 张封面</small>
            <button type="button" className="text-btn" onClick={clear}>
              查看全部
            </button>
          </div>
        ) : (
          <div className="atlas-tabs" role="group" aria-label="封面分类">
            {groups.map((g) => (
              <button
                key={g}
                type="button"
                className="inline"
                aria-pressed={g === group}
                onClick={(e) => {
                  setGroup(g)
                  e.currentTarget.scrollIntoView({ inline: 'nearest', block: 'nearest' })
                }}
              >
                {g === '收藏' && <Heart size={13} fill={likes.length ? 'currentColor' : 'none'} />}
                {g}
              </button>
            ))}
          </div>
        )}
      </div>
      {temporary && (
        <small role="status" className="atlas-warning">
          设备存储不可用，本次收藏仅临时保留。
        </small>
      )}
      <div className="atlas-results" ref={results}>
        {list.length ? (
          <div className="atlas-grid">
            {list.map((id) => {
              const liked = likes.includes(id)
              const active = id === selection
              return (
                <div className="atlas-card" key={id}>
                  <button
                    type="button"
                    aria-label={coverName(id)}
                    aria-pressed={active}
                    className="atlas-pick"
                    onClick={() => choose(id)}
                  >
                    <span className="atlas-thumb">
                      <img loading="lazy" decoding="async" src={coverPath(id)} alt="" />
                      {active && <Check size={20} />}
                    </span>
                    <span className="atlas-label">
                      <b>{coverName(id)}</b>
                      <small>{coverScene(id)}</small>
                    </span>
                  </button>
                  <button
                    type="button"
                    className="atlas-like"
                    aria-label={(liked ? '取消收藏' : '收藏') + coverName(id)}
                    aria-pressed={liked}
                    onClick={() => toggle(id)}
                  >
                    <Heart size={17} fill={liked ? 'currentColor' : 'none'} />
                  </button>
                </div>
              )
            })}
          </div>
        ) : (
          <div className="atlas-empty">
            {searching ? <Compass size={29} /> : <Heart size={27} />}
            <b>{searching ? '「' + query.trim() + '」封面暂未更新' : '还没有收藏的封面'}</b>
            <small>
              {searching
                ? '试试所在国家、附近的城市，或用自己的照片。'
                : '轻点封面旁的爱心，喜欢的风景就会留在这里。'}
            </small>
            <div className="inline">
              {searching ? (
                <button
                  type="button"
                  className="text-btn inline"
                  onClick={() => {
                    close()
                    pickPhoto()
                  }}
                >
                  <ImagePlus size={16} />
                  选照片
                </button>
              ) : (
                <button type="button" className="text-btn" onClick={clear}>
                  去逛逛
                </button>
              )}
            </div>
          </div>
        )}
      </div>
      <div className="atlas-foot inline spread">
        <small>
          {group === '收藏' && !searching ? '本机收藏' : '当前选择'} ·{' '}
          {group === '收藏' && !searching
            ? likes.length + ' 张'
            : selection === 'photo'
              ? '我的照片'
              : coverName(selection)}
        </small>
        <button
          type="button"
          className="text-btn inline"
          onClick={() => choose(defaultCover)}
          disabled={selection === defaultCover}
        >
          <RotateCcw size={14} />
          恢复默认
        </button>
      </div>
    </Sheet>
  )
}
