import { useEffect, useRef, useState } from 'react'
import { Camera, ChevronLeft, ChevronRight, Pause, Play, ScanLine } from 'lucide-react'
import { Sheet, useWay } from './ui'
import { encodeTripCodes, Receiver } from './sequence'

export function Transfer() {
  const { book, show } = useWay()
  const [frames, setFrames] = useState<string[]>([])
  const [error, setError] = useState('')
  const [at, setAt] = useState(0)
  const [running, run] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const real = book.trips.filter((t) => !t.demo)
    encodeTripCodes(real.length ? real : book.trips)
      .then((x) => {
        setFrames(x)
        run(x.length > 1)
      })
      .catch((e) => setError(e.message))
  }, [book])
  useEffect(() => {
    if (!running) return
    const id = setInterval(() => setAt((n) => (n + 1) % frames.length), 810)
    return () => clearInterval(id)
  }, [running, frames])
  useEffect(() => {
    let stale = false
    if (canvas.current && frames[at])
      import('qrcode').then((lib) => {
        if (!stale)
          lib.default.toCanvas(canvas.current, frames[at], {
            scale: 7,
            errorCorrectionLevel: 'L',
            margin: 4,
          })
      })
    return () => {
      stale = true
    }
  }, [frames, at])
  function step(d: number) {
    run(false)
    setAt((at + d + frames.length) % frames.length)
  }
  return (
    <Sheet title="出示传账码">
      <div className="form-pad scan">
        {error ? (
          <>
            <p className="notice">{error}</p>
            <button className="secondary" onClick={() => show({ type: 'settings' })}>
              返回设置
            </button>
          </>
        ) : (
          <>
            <p className="explain">
              用另一台设备打开「沿途」→ 设置 → 扫码接收。对准下方图案，保持不动直到接收完毕。
              {book.trips.some((t) => !t.demo) ? '仅传个人旅程。' : '仅传示例。'}
            </p>
            <canvas aria-label="动态传账码" ref={canvas} />
            {frames.length > 0 && (
              <div className="inline scan-buttons">
                <button className="circle" aria-label="上一个码" onClick={() => step(-1)}>
                  <ChevronLeft />
                </button>
                <button className="pill inline" onClick={() => run(!running)}>
                  {running ? <Pause size={16} /> : <Play size={16} />}
                  {at + 1} / {frames.length}
                </button>
                <button className="circle" aria-label="下一个码" onClick={() => step(1)}>
                  <ChevronRight />
                </button>
              </div>
            )}
            <div className="notice">码内含账目，可被附近的人读取。请在私密环境使用，传完后关闭。</div>
          </>
        )}
      </div>
    </Sheet>
  )
}
export function Scan({ pair, back }: { pair?: (value: string) => void; back?: () => void }) {
  const { show } = useWay()
  const [msg, setMsg] = useState('')
  const [progress, setProgress] = useState({ received: 0, total: 0 })
  const [running, setRunning] = useState(false)
  const video = useRef<HTMLVideoElement>(null)
  const receiver = useRef(new Receiver())
  useEffect(() => {
    if (!running) return
    let done = false,
      stream: MediaStream | undefined,
      timer = 0
    const stop = () => {
      done = true
      stream?.getTracks().forEach((t) => t.stop())
      window.clearTimeout(timer)
    }
    const pause = () => {
      if (document.hidden) {
        stop()
        setRunning(false)
      }
    }
    document.addEventListener('visibilitychange', pause)
    async function start() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw Error()
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 1280 },
          },
        })
        if (done || !video.current) {
          stop()
          return
        }
        const view = video.current
        view.srcObject = stream
        await view.play()
        const canvas = document.createElement('canvas')
        const ctx = canvas.getContext('2d', { willReadFrequently: true })!
        const decoder = (await import('jsqr')).default
        async function tick() {
          if (done) return
          try {
            const min = Math.min(view.videoWidth, view.videoHeight)
            if (min > 0 && view.readyState >= 2) {
              const size = Math.min(min, 800)
              if (canvas.width !== size) {
                canvas.width = size
                canvas.height = size
              }
              ctx.drawImage(
                view,
                (view.videoWidth - min) / 2,
                (view.videoHeight - min) / 2,
                min,
                min,
                0,
                0,
                size,
                size,
              )
              const code = decoder(ctx.getImageData(0, 0, size, size).data, size, size, {
                inversionAttempts: 'dontInvert',
              })
              if (code && pair) {
                if (/^wb1\.[A-Za-z0-9_-]{43}$/.test(code.data)) {
                  stop()
                  pair(code.data)
                  return
                }
                setMsg('请扫「私人云同步」中出示的同步码。')
              } else if (code) {
                const state = await receiver.current.add(code.data)
                if (done) return
                if (state) {
                  setProgress({ received: state.received, total: state.total })
                  if (state.items) {
                    stop()
                    show({ type: 'import', items: state.items })
                    return
                  }
                  setMsg('接收中，漏掉的码会自动重播')
                } else setMsg('请扫传账码，安装链接只用于打开应用')
              }
            }
            timer = window.setTimeout(tick, 140)
          } catch {
            stop()
            setRunning(false)
            setMsg('传账码有误或来自另一组数据。请退出重扫或改用文件导入。')
          }
        }
        void tick()
      } catch {
        if (!done) {
          stop()
          setRunning(false)
          setMsg(
            pair
              ? '无法开启相机。请允许相机权限，或改用粘贴同步码。'
              : '无法开启相机。请允许相机权限，或用「导入备份」选择 JSON 文件。',
          )
        }
      }
    }
    void start()
    return () => {
      stop()
      document.removeEventListener('visibilitychange', pause)
    }
  }, [running, show, pair])
  return (
    <Sheet title={pair ? '扫描同步码' : '扫码接收'} close={back}>
      <div className="form-pad scan">
        <p className="explain">
          将另一台设备上的{pair ? '同步码' : '传账码'}
          放进取景框，完整露出白边。只用本机相机读取，不上传画面。
        </p>
        <div className="scanner">
          {running ? <video ref={video} muted autoPlay playsInline /> : <ScanLine size={65} />}
        </div>
        {progress.total > 0 && (
          <>
            <b>
              已接收 {progress.received} / {progress.total} 张
            </b>
            <div className="track">
              <i style={{ width: (progress.received / progress.total) * 100 + '%' }} />
            </div>
          </>
        )}
        {msg && (
          <div role="status" className="notice">
            {msg}
          </div>
        )}
        {!running ? (
          <button
            className="primary"
            onClick={() => {
              setMsg('')
              setRunning(true)
            }}
          >
            <Camera size={18} />
            打开相机
          </button>
        ) : (
          <button className="secondary" onClick={() => setRunning(false)}>
            暂停扫描
          </button>
        )}
        {pair ? (
          <button className="text-btn" onClick={back}>
            改用粘贴同步码
          </button>
        ) : (
          <button className="text-btn" onClick={() => show({ type: 'settings' })}>
            改用 JSON 文件导入
          </button>
        )}
      </div>
    </Sheet>
  )
}
