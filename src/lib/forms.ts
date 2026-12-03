/**
 * Validation timing for every react-hook-form form in Nudge:
 * no errors until the user presses submit (not on blur), then errors update live while fixing.
 *
 *   useForm<T>({ resolver: zodResolver(schema), ...formBehavior, defaultValues })
 *
 * Pair with <SubmitButton pending={isSubmitting}> (never disabled for invalid forms).
 */
export const formBehavior = { mode: "onSubmit", reValidateMode: "onChange" } as const;
