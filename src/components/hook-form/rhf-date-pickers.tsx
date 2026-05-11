import type { DatePickerProps } from "@mui/x-date-pickers/DatePicker";
import { DatePicker } from "@mui/x-date-pickers/DatePicker";
import type { DateTimePickerProps } from "@mui/x-date-pickers/DateTimePicker";
import { DateTimePicker } from "@mui/x-date-pickers/DateTimePicker";
import { Controller, useFormContext } from "react-hook-form";

type BaseProps<TDate> = {
  name: string;
  helperText?: React.ReactNode;
};

type HookFormDatePickerProps<TDate> = BaseProps<TDate> &
  Omit<DatePickerProps<TDate>, "value" | "onChange"> & {
    onChange?: DatePickerProps<TDate>["onChange"];
  };

type HookFormDateTimePickerProps<TDate> = BaseProps<TDate> &
  Omit<DateTimePickerProps<TDate>, "value" | "onChange"> & {
    onChange?: DateTimePickerProps<TDate>["onChange"];
  };

export function RHFDatePicker<TDate>({ name, helperText, slotProps, onChange, ...pickerProps }: HookFormDatePickerProps<TDate>) {
  const { control } = useFormContext();

  return (
    <Controller
      name={name}
      control={control}
      render={({ field, fieldState: { error } }) => (
        <DatePicker
          {...pickerProps}
          value={(field.value as TDate | null | undefined) ?? null}
          onChange={(newValue, context) => {
            field.onChange(newValue);
            onChange?.(newValue, context);
          }}
          slotProps={{
            ...slotProps,
            textField: {
              ...slotProps?.textField,
              error: !!error,
              helperText: error?.message ?? helperText ?? (slotProps?.textField as any)?.helperText,
            },
          }}
        />
      )}
    />
  );
}

export function RHFDateTimePicker<TDate>({ name, helperText, slotProps, onChange, ...pickerProps }: HookFormDateTimePickerProps<TDate>) {
  const { control } = useFormContext();

  return (
    <Controller
      name={name}
      control={control}
      render={({ field, fieldState: { error } }) => (
        <DateTimePicker
          {...pickerProps}
          value={(field.value as TDate | null | undefined) ?? null}
          onChange={(newValue, context) => {
            field.onChange(newValue);
            onChange?.(newValue, context);
          }}
          slotProps={{
            ...slotProps,
            textField: {
              ...slotProps?.textField,
              error: !!error,
              helperText: error?.message ?? helperText ?? (slotProps?.textField as any)?.helperText,
            },
          }}
        />
      )}
    />
  );
}
