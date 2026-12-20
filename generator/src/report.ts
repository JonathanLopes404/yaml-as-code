import type { Plan, ResourceStatus } from './sync/types'

const LABEL: Record<Exclude<ResourceStatus, 'skip'>, string> = {
  create: 'create',
  update: 'update',
  merge: 'merge',
  conflict: 'conflict',
  delete: 'delete',
}

/** The text `plan` and `sync` print. */
export class Report {
  static render(plan: Plan): string {
    const lines: string[] = []
    let skipped = 0

    for (const resource of plan.resources) {
      if (resource.status === 'skip') {
        skipped += 1
        continue
      }

      const changed = resource.files.filter(
        (file) => file.action !== 'unchanged',
      )

      const note = Report.note(resource.status)
      lines.push(
        `  ${LABEL[resource.status].padEnd(9)}${resource.key.padEnd(48)}(${changed.length} ${changed.length === 1 ? 'file' : 'files'}${note})`,
      )

      for (const file of resource.files) {
        if (file.action === 'keep-edited') {
          lines.push(`            kept, edited by hand: ${file.path}`)
        }
      }
    }

    for (const step of plan.migrations) {
      lines.push(
        `  ${'migrate'.padEnd(9)}${step.resource.padEnd(48)}(${step.name})`,
      )
    }

    for (const edit of plan.aliases) {
      lines.push(`  ${'aliases'.padEnd(9)}${edit.path}`)
    }

    lines.push(`  skip     ${skipped} resources unchanged`)

    return lines.join('\n')
  }

  private static note(status: ResourceStatus): string {
    if (status === 'merge') {
      return ', my edits are kept'
    }

    if (status === 'conflict') {
      return ', needs a manual fix'
    }

    return ''
  }
}
