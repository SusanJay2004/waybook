import { blank, newTrip, shift, type Plan, type Cat, type Trip } from './model'

// Fictional sample. It is kept separate from personal trip totals.
export function sample(): Trip {
  const t: Trip = {
    ...newTrip(),
    cover: 'rail',
    id: 'example',
    demo: true,
    name: '镰仓海岸漫游',
    start: '2026-06-12',
    end: '2026-06-15',
    mode: 'friends',
    people: 3,
    budget: 250000,
    memo: '这是用来试一试的示例旅程。点右上方的「新建」可以开始自己的旅行。',
  }
  const add = (
    day: number,
    time: string,
    title: string,
    cat: Cat,
    amount: number,
    split = false,
    type?: Plan['type'],
    note = '',
    until = '',
  ) => {
    const date = day ? shift(t.start, day - 1) : 'pre'
    const id = 'route-' + t.plans.length
    if (type)
      t.plans.push({
        id,
        title,
        date,
        time,
        note,
        type,
        until,
        actual: '',
        done: day === 1,
        end: type === 'stay' ? t.end : date,
      })
    if (amount >= 0)
      t.expenses.push({
        ...blank(t, date),
        title,
        cat,
        time,
        id: 'expense-' + t.expenses.length,
        amount,
        share: split ? 'split' : 'mine',
        link: type ? id : '',
      })
  }
  add(0, '', '往返机票', 'flight', 89500)
  add(0, '', '上网卡', 'prep', 3600)
  add(1, '09:15', '东京 → 镰仓', 'rail', 4580, false, 'rail', '乘横须贺线，到站后寄存行李', '10:20')
  add(1, '11:00', '小町通', 'play', -1, false, 'spot', '逛小店，挑一张明信片')
  add(1, '12:30', '小町通 · 海鲜丼', 'food', 7850)
  add(1, '13:50', '江之电一日券', 'ride', 3280)
  add(1, '14:30', '长谷寺', 'ticket', 2080, false, 'spot', '看绣球花，登观景台望海')
  add(1, '15:45', '海盐冰咖啡', 'drink', 2650)
  add(1, '17:00', '七里滨海景民宿', 'stay', 115200, true, 'stay', '沿海边步行，傍晚在露台看日落')
  add(2, '07:30', '镰仓高校前站', 'play', -1, false, 'spot', '早起拍电车')
  add(2, '11:00', '江之岛', 'play', -1, false, 'spot', '沿参道步行至展望台')
  add(2, '12:30', '江之岛午餐', 'food', 22500, true)
  add(2, '16:00', '海边露台咖啡', 'drink', 3200)
  add(3, '10:00', '由比滨海滩', 'play', -1, false, 'spot')
  add(3, '18:00', '炭火烧鸟', 'food', 9900)
  add(4, '10:30', '返程 · 东京', 'rail', 4300, false, 'rail')
  t.pack = ['护照与签证', '手机上网卡', '相机与备用电池', '雨伞和防晒霜'].map((title, i) => ({
    id: 'pack-' + i,
    title,
    done: i < 3,
  }))
  return t
}
