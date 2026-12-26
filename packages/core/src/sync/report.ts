import type { FilePlan, Plan } from './types.ts'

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

      lines.push(`  ${resource.status.padEnd(9)}${resource.id}`)

      for (const file of resource.files) {
        if (file.action !== 'unchanged') {
          lines.push(`             ${Report.file(file)}`)
        }
      }
    }

    lines.push(`  skip     ${skipped} resources unchanged`)

    return lines.join('\n')
  }

  private static file(file: FilePlan): string {
    if (file.action === 'keep') {
      return `kept, delete it by hand if unused: ${file.path}`
    }

    const from = file.from ? `${file.from} -> ` : ''

    return `${file.action}: ${from}${file.path}`
  }
}
