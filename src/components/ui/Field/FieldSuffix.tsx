"use client";

/**
 * Fixed unit at the end of the box (`.campo__suffisso`, #1014). It is not a
 * label, so the field keeps its name; the field reads it as part of its
 * description. Touching it puts the focus in the field.
 */
export function FieldSuffix({
  id,
  inputId,
  text,
}: {
  id: string;
  inputId: string;
  text: string;
}) {
  return (
    <span
      className="campo__suffisso"
      id={id}
      // The focus never leaves a field that already has it.
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => document.getElementById(inputId)?.focus()}
    >
      {text}
    </span>
  );
}
