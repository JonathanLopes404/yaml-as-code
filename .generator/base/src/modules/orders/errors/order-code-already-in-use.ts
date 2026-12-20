/** Another order already has this code. */
export class OrderCodeAlreadyInUse extends Error {
  constructor() {
    super('Order code already in use')
    this.name = 'OrderCodeAlreadyInUse'
  }
}
