export interface Template {
  /** `model/entity`. */
  id: string
  /** The file the body came from, for error messages. */
  file: string
  path: HandlebarsTemplateDelegate
  body: HandlebarsTemplateDelegate
}

export interface TemplateParts {
  path?: string
  body: string
}
