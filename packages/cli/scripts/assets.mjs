// Packs what `yac init` installs: the skill (SKILL.md plus the documentation)
// and the instructions for AI agents.
import { chmod, cp, rm } from 'node:fs/promises'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '../../..')
const skill = path.resolve(import.meta.dirname, '../assets/skills/yac')

await rm(skill, { recursive: true, force: true })
await cp(path.join(root, 'skills/yac'), skill, { recursive: true })
await cp(path.join(root, 'docs'), path.join(skill, 'docs'), { recursive: true })
const agents = path.resolve(import.meta.dirname, '../assets/agents')
await rm(agents, { recursive: true, force: true })
await cp(path.join(root, 'agents'), agents, { recursive: true })
await chmod(path.resolve(import.meta.dirname, '../dist/bin.js'), 0o755)
