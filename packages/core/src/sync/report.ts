import type { Operation } from '../database/types.ts'
import type { DatabasePlan, FilePlan, Plan } from './types.ts'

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

    if (plan.database) {
      lines.push(...Report.database(plan.database))
    }

    return lines.join('\n')
  }

  private static database(database: DatabasePlan): string[] {
    const { migrations, blocked } = database

    return [
      ...migrations.flatMap(({ file, operations }) => [
        file ? `  migration ${file.path}` : '  database (no migration file)',
        ...operations.map((item) => `             ${Report.operation(item)}`),
      ]),
      ...blocked.map((reason) => `  blocked  ${reason}`),
    ]
  }

  private static operation(item: Operation): string {
    const target = [
      'schema' in item && item.schema,
      'table' in item ? item.table : 'name' in item && item.name,
    ].filter(Boolean)

    const detail =
      item.operation === 'addColumn'
        ? item.column.name
        : item.operation === 'dropColumn' && item.name

    return [item.operation, target.join('.'), detail].filter(Boolean).join(' ')
  }

  private static file(file: FilePlan): string {
    if (file.action === 'keep') {
      return `kept, delete it by hand if unused: ${file.path}`
    }

    const from = file.from ? `${file.from} -> ` : ''

    return `${file.action}: ${from}${file.path}`
  }
}
