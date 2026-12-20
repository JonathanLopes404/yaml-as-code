/** There is no user with this id. */
export class UserNotFound extends Error {
  constructor() {
    super('User not found')
    this.name = 'UserNotFound'
  }
}
