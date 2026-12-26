export const USER = `kind: model
name: User
module: users
description: A person who can sign in.
fields:
  - name: id
    description: Identifier.
    type: uuid
    primary_key: true
  - name: name
    description: Full name.
    type: person_name
  - name: role
    description: What the user may do.
    type: UserRole
  - name: birthDate
    description: Day of birth.
    type: date
    required: false
relationships:
  - name: company
    description: Where the user works.
    type: belongs_to
    model: companies.Company
`

export const MANIFESTS: Record<string, string> = {
  'users/models/user.yaml': USER,
  'users/enums/user-role.yaml': `kind: enum
name: UserRole
module: users
description: What a user may do.
values:
  - { name: ADMIN, value: admin, description: Manages users. }
  - { name: MEMBER, value: member }
`,
  'users/custom-field-types/person-name.yaml': `kind: custom_field_type
name: person_name
module: users
description: The name of a person.
type: string
min_length: 1
max_length: 255
`,
  'companies/models/company.yaml': `kind: model
name: Company
module: companies
description: An employer.
fields:
  - name: id
    description: Identifier.
    type: integer
    primary_key: true
`,
}
