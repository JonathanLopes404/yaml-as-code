import path from 'node:path'
import { typescript } from '@yaml-as-code/typescript'

export const LANGUAGES = [typescript]

/** The skill `yac init` copies into a project; written by the build. */
export const SKILL_DIRECTORY = path.resolve(
  import.meta.dirname,
  '../assets/skills/yac',
)

/** The instructions for AI agents it installs. */
export const AGENTS_DIRECTORY = path.resolve(
  import.meta.dirname,
  '../assets/agents',
)
