/** Another user already registered with this e-mail. */
export class EmailAlreadyInUse extends Error {
  constructor() {
    super('Email already in use')
    this.name = 'EmailAlreadyInUse'
  }
}
