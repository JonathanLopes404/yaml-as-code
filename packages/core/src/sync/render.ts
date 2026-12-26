import { CheckError } from '../errors.ts'
import type { Language } from '../language.ts'
import { Graph } from '../manifests/graph.ts'
import { SafePath } from '../paths.ts'
import { TemplateSet } from '../templates/set.ts'
import type { Output } from './types.ts'

export class Outputs {
  /** Every file the manifests ask for, rendered in memory. */
  static async render(root: string, language: Language): Promise<Output[]> {
    const graph = await Graph.load(root)
    const templates = await TemplateSet.load(root, language)
    const outputs: Output[] = []
    const owners = new Map<string, string>()

    for (const resource of graph.resources) {
      for (const template of language.templatesFor(resource)) {
        const file = await SafePath.check(
          root,
          templates.path(template, resource),
        )

        const owner = `${resource.id} (${template})`
        const other = owners.get(file.toLowerCase())

        if (other) {
          throw new CheckError([
            { file, message: `written by both ${other} and ${owner}` },
          ])
        }

        owners.set(file.toLowerCase(), owner)

        const context = language.context({
          template,
          resource,
          graph,
          pathOf: (id, target) => templates.path(id, target),
        })

        outputs.push({
          id: resource.id,
          template,
          path: file,
          text: templates.render(template, context),
        })
      }
    }

    return outputs
  }
}
