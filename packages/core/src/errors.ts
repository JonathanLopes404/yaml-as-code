import type { Diagnostic } from './types.ts'

/** An expected failure, shown to the person as a message, without a stack. */
export class YacError extends Error {}

/** Every problem found in the manifests, the templates or the config. */
export class CheckError extends YacError {
  constructor(readonly diagnostics: Diagnostic[]) {
    super(diagnostics.map(CheckError.format).join('\n'))
  }

  static format({ file, line, message }: Diagnostic): string {
    const at = line === undefined ? file : `${file}:${line}`

    return at ? `${at}: ${message}` : message
  }
}
