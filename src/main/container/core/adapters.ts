import 'reflect-metadata'
import { PasswordHasherToken } from '@core/ports/password-hasher'
import { TransactionToken } from '@core/ports/transaction'
import { container } from 'tsyringe'
import { ScryptPasswordHasher } from '@/infra/crypto/scrypt-password-hasher'
import { DatabaseToken } from '@/infra/kysely/database'
import { KyselyTransaction } from '@/infra/kysely/transaction'

// Ports have no generated implementation: each adapter is written by hand and
// bound here. The repositories, queries and presenters are bound in the
// generated files beside this one.
container.register(PasswordHasherToken, { useClass: ScryptPasswordHasher })

// The database is bound later (the server and the tests each bring their own),
// so the transaction is built when it is first asked for.
container.register(TransactionToken, {
  useFactory: (dependencyContainer) =>
    new KyselyTransaction(dependencyContainer.resolve(DatabaseToken)),
})
