import type { Handoff, Snapshot } from './types'
import { meta } from './workspace'

/** 导出的是签发时冻结的凭证，而不是当前共享记录。 */
export function exportHandoff(run: Snapshot, handoff?: Handoff) {
  const frozen = handoff?.run ?? run
  const text = JSON.stringify({
    workspace: meta.title,
    run: frozen,
    handoff: handoff ?? null,
  }, null, 2)
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json;charset=utf-8' }))
  const anchor = Object.assign(document.createElement('a'), {
    href: url,
    download: meta.slug + '-' + run.id.slice(0, 8) + '.json',
  })
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
