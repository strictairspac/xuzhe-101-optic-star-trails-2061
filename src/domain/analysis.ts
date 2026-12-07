import type { Item, Parameters, Result } from '../core/types'
import { numberLabel as format } from '../core/workspace'

const angularSpeed = 2 * Math.PI / 86164.09

export function evaluate(items: Item[], parameters: Parameters): Result {
  const exposure = Number(parameters.exposure)
  const budget = Number(parameters.budget)
  const rows = items.map(item => {
    const pitch = Number(item.values.pitch) / 1000
    const declination = Number(item.values.dec) * Math.PI / 180
    const rate = angularSpeed * Math.max(0, Math.cos(declination)) * Number(item.values.focal) / pitch
    const drift = rate * exposure
    return { item, drift, limit: rate > 1e-8 ? budget / rate : null, over: drift > budget }
  })
  const over = rows.filter(row => row.over).length
  const minimum = rows.reduce<number | null>((best, row) =>
    row.limit === null ? best : Math.min(best ?? row.limit, row.limit), null)
  return {
    headline: !rows.length ? '等待机位数据' : over ? '存在超预算机位' : '所选机位均在预算内',
    summary: `按 ${format(exposure)} s 档、${format(budget)} px 预算核对。超预算机位应缩短曝光，再在取景中心放大确认。`,
    metrics: [
      { label: '超预算机位', value: `${over} / ${rows.length}`, detail: '中心估算超过像素预算' },
      { label: '最大拖尾', value: `${format(Math.max(0, ...rows.map(row => row.drift)))} px`, detail: '选中机位的最大位移' },
      { label: '同档曝光上限', value: minimum === null ? '未形成有限值' : `${format(minimum)} s`, detail: '所有选中机位同时满足预算的估算值' },
    ],
    findings: rows.map(({ item, drift, limit, over }) => ({
      id: item.id, title: item.name, tone: over ? 'warn' : 'good', value: `${format(drift)} px`,
      detail: limit === null ? '中心靠近天极，此近似下未形成有限上限。' : `按当前焦距及像元，曝光上限为 ${format(limit)} s。`,
    })),
    plot: { title: '机位拖尾与像素预算', unit: 'px', variant: 'bars', marks: rows.map(row => ({ label: row.item.name, value: row.drift, limit: budget })) },
  }
}
