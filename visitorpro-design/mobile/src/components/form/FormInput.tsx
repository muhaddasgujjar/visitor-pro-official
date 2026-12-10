import { Controller, type Control, type FieldPath, type FieldValues } from 'react-hook-form';

import { Input, type InputProps } from '@/components/ui';

type FormInputProps<T extends FieldValues> = Omit<InputProps, 'value' | 'onChangeText' | 'error' | 'valid'> & {
  control: Control<T>;
  name: FieldPath<T>;
  /** Show a green check once the field was left with a value that passes its rule. */
  showValid?: boolean;
};

/** Input bound to React Hook Form; shows the Zod message under the field. */
export function FormInput<T extends FieldValues>({ control, name, showValid = false, ...rest }: FormInputProps<T>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => {
        const value = typeof field.value === 'string' ? field.value : '';
        return (
          <Input
            {...rest}
            ref={field.ref}
            value={value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={fieldState.error?.message}
            valid={showValid && fieldState.isTouched && !fieldState.invalid && value.trim() !== ''}
          />
        );
      }}
    />
  );
}
