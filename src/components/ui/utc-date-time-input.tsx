import { Input } from "./input";
import type { ComponentProps } from "react";

/** Display/edit UTC wall time natively without changing the ISO API value or shifting time zones. */
export function UtcDateTimeInput({
  value, onChange, ...props
}: Omit<ComponentProps<typeof Input>, "type" | "value" | "onChange"> & {
  value?: string;
  onChange?: (value: string) => void;
}) {
  return <Input {...props} type="datetime-local" dir="ltr" step="any"
    value={value?.endsWith("Z") ? value.slice(0, -1) : ""}
    onChange={event => {
      const [time, fraction] = event.target.value.split(".");
      onChange?.(time ? time + (time.length === 16 ? ":00" : "") + (fraction ? "." + fraction.padEnd(3, "0") : "") + "Z" : "");
    }}
  />;
}
