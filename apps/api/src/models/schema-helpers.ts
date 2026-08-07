export const safeIntegerValidator = {
  message: "{PATH} must be a safe integer.",
  validator: (value: number): boolean => Number.isSafeInteger(value),
} as const;

export const optionalSafeIntegerValidator = {
  message: "{PATH} must be null or a safe integer.",
  validator: (value: number | null | undefined): boolean =>
    value === null || value === undefined || Number.isSafeInteger(value),
} as const;

export function nonNegativeIntegerField() {
  return {
    max: Number.MAX_SAFE_INTEGER,
    min: 0,
    required: true,
    type: Number,
    validate: safeIntegerValidator,
  } as const;
}

export function signedIntegerField() {
  return {
    max: Number.MAX_SAFE_INTEGER,
    min: Number.MIN_SAFE_INTEGER,
    required: true,
    type: Number,
    validate: safeIntegerValidator,
  } as const;
}

export const requiredString = {
  required: true,
  trim: true,
  type: String,
} as const;

export const baseSchemaOptions = {
  strict: "throw",
  timestamps: true,
  versionKey: false,
} as const;
