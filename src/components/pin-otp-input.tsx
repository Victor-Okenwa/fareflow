"use client";

import * as React from "react";
import { REGEXP_ONLY_DIGITS } from "input-otp";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@/components/ui/input-otp";
import { cn } from "@/lib/utils";

interface PinOtpInputProps {
  id?: string;
  name?: string;
  value?: string;
  onChange?: (value: string) => void;
  required?: boolean;
  autoFocus?: boolean;
  className?: string;
}

export function PinOtpInput({
  id,
  name,
  value: controlledValue,
  onChange,
  required = true,
  autoFocus = false,
  className,
}: PinOtpInputProps) {
  const [internalValue, setInternalValue] = React.useState("");
  const isControlled = controlledValue !== undefined;
  const value = isControlled ? controlledValue : internalValue;

  function handleChange(next: string) {
    const cleaned = next.replace(/\D/g, "").slice(0, 6);
    if (!isControlled) {
      setInternalValue(cleaned);
    }
    onChange?.(cleaned);
  }

  return (
    <div className={cn("flex flex-col items-center", className)}>
      {name ? (
        <input
          type="text"
          name={name}
          value={value}
          onChange={() => {}}
          minLength={6}
          maxLength={6}
          pattern="\d{6}"
          required={required}
          tabIndex={-1}
          aria-hidden="true"
          className="sr-only"
        />
      ) : null}
      <InputOTP
        id={id}
        maxLength={6}
        pattern={REGEXP_ONLY_DIGITS}
        inputMode="numeric"
        value={value}
        onChange={handleChange}
        autoFocus={autoFocus}
      >
        <InputOTPGroup>
          {[0, 1, 2, 3, 4, 5].map((index) => (
            <InputOTPSlot
              key={index}
              index={index}
              className="size-10 text-base font-semibold"
            />
          ))}
        </InputOTPGroup>
      </InputOTP>
    </div>
  );
}
