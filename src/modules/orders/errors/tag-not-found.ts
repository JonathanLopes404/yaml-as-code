/** One of the tags does not exist. */
export class TagNotFound extends Error {
  constructor() {
    super('Tag not found')
    this.name = 'TagNotFound'
  }
}
