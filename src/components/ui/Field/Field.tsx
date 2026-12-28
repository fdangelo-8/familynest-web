import {
  Children,
  cloneElement,
  isValidElement,
  useId,
  type InputHTMLAttributes,
  type ReactElement,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { cx } from "../cx";
import { Icon } from "../Icon/Icon";
import { FieldShell, useFieldIds, type FieldShellProps } from "./FieldShell";

// The date and time fields are client components of their own file; the
// pages keep importing them from here.
export { DateField, TimeField, type DateFieldProps } from "./DateTimeFields";

export type TextFieldProps = FieldShellProps &
  Omit<InputHTMLAttributes<HTMLInputElement>, "className" | "children"> & {
    multiline?: false;
    /** Fixed unit at the end of the box, e.g. «€» (#1014) */
    suffix?: string;
  };

export type TextAreaFieldProps = FieldShellProps &
  Omit<
    TextareaHTMLAttributes<HTMLTextAreaElement>,
    "className" | "children"
  > & {
    multiline: true;
    suffix?: never;
  };

const SHELL_KEYS = [
  "label",
  "help",
  "error",
  "className",
  "multiline",
  "grouped",
  "groupErrorId",
  "suffix",
  "inside",
];

/** Types whose native control always shows a format or a value. */
const ALWAYS_UP_TYPES = new Set(["date", "time", "datetime-local", "month"]);

/** Props that belong to the control itself, without the field wrapper ones. */
function controlProps(props: object): Record<string, unknown> {
  const rest: Record<string, unknown> = { ...props };
  for (const key of SHELL_KEYS) delete rest[key];
  return rest;
}

/** Text input; with `multiline` it is a textarea. */
export function TextField(props: TextFieldProps | TextAreaFieldProps) {
  const { label, help, error, className, id, grouped, groupErrorId, inside } =
    props;
  const suffix = props.multiline ? undefined : props.suffix;
  const { inputId, suffixId, helpId, errorId, described } = useFieldIds(
    id,
    help,
    error,
    groupErrorId,
    suffix,
  );
  const rest = controlProps(props);
  const type = props.multiline ? undefined : (props.type ?? "text");
  // The label can sit on the value only when the field has no placeholder
  // of its own and shows nothing by itself (a blank placeholder tells CSS
  // when the field is empty).
  const always =
    props.multiline ||
    props.placeholder !== undefined ||
    (type !== undefined && ALWAYS_UP_TYPES.has(type));

  return (
    <FieldShell
      {...{
        label,
        help,
        error,
        className,
        inputId,
        helpId,
        errorId,
        always,
        grouped,
        groupErrorId,
        suffix,
        suffixId,
        inside,
      }}
    >
      {props.multiline ? (
        <textarea
          rows={3}
          {...rest}
          id={inputId}
          className="campo__input"
          {...described}
        />
      ) : (
        <input
          type="text"
          placeholder=" "
          {...rest}
          id={inputId}
          className="campo__input"
          {...described}
        />
      )}
    </FieldShell>
  );
}

export type SelectFieldProps = FieldShellProps &
  Omit<SelectHTMLAttributes<HTMLSelectElement>, "className">;

/** Select with the `chevron-down` arrow. Children are the `<option>` elements. */
export function SelectField({
  label,
  help,
  error,
  className,
  id,
  grouped,
  groupErrorId,
  children,
  ...rest
}: SelectFieldProps) {
  const { inputId, helpId, errorId, described } = useFieldIds(
    id,
    help,
    error,
    groupErrorId,
  );
  return (
    <FieldShell
      {...{
        label,
        help,
        error,
        className,
        inputId,
        helpId,
        errorId,
        grouped,
        groupErrorId,
      }}
      always
    >
      <div className="campo__select-box">
        <select {...rest} id={inputId} className="campo__input" {...described}>
          {children}
        </select>
        <Icon name="chevron-down" size="s" />
      </div>
    </FieldShell>
  );
}

/** Two fields side by side (`.campo-doppio`). */
export function FieldPair({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={cx("campo-doppio", className)}>{children}</div>;
}

type GroupChildProps = {
  error?: string;
  columns?: boolean;
  children?: ReactNode;
};

type GroupError = { id: string; text: string };

/**
 * Hands the box and an own error id to each field of a group (nested rows
 * included) and collects the error texts, one per wrong field, in order.
 */
function linkGroupChildren(
  children: ReactNode,
  prefix: string,
  errors: GroupError[],
): ReactNode {
  return Children.map(children, (child) => {
    if (!isValidElement<GroupChildProps>(child)) return child;
    if (child.props.columns) {
      return cloneElement(
        child as ReactElement<{ groupErrorId?: string; children?: ReactNode }>,
        {
          groupErrorId: prefix,
          children: linkGroupChildren(child.props.children, prefix, errors),
        },
      );
    }
    const id = `${prefix}-${errors.length}`;
    if (child.props.error) errors.push({ id, text: child.props.error });
    else errors.push({ id, text: "" });
    return cloneElement(
      child as ReactElement<{ grouped?: boolean; groupErrorId?: string }>,
      { grouped: true, groupErrorId: id },
    );
  });
}

/**
 * Joined fields (`.campo-unito`): one box with a thin line between the
 * fields, which lose their own border. Focus and error concern only the field
 * involved. The error text of the first wrong field sits under the block and
 * is linked to that field with `aria-describedby`: the page passes `error` to
 * the wrong field as usual.
 *
 * `columns` puts the fields side by side. Inside another `FieldGroup` it is a
 * row of that block (for example expiry and code of a card).
 */
export function FieldGroup({
  children,
  columns,
  groupErrorId,
  className,
}: {
  children: ReactNode;
  columns?: boolean;
  /** Set by the outer `FieldGroup` on a row. Do not pass it by hand. */
  groupErrorId?: string;
  className?: string;
}) {
  const generated = useId();
  if (groupErrorId !== undefined) {
    // Row of an outer group: the outer group already linked the fields.
    return <div className="campo-unito__colonne">{children}</div>;
  }
  const errors: GroupError[] = [];
  const linked = linkGroupChildren(children, `${generated}-errore`, errors);
  return (
    <div className={cx("campo-gruppo", className)}>
      <div className={cx("campo-unito", columns && "campo-unito--colonne")}>
        {linked}
      </div>
      {errors
        .filter((e) => e.text)
        .map((e) => (
          <p className="campo__errore" id={e.id} key={e.id}>
            <Icon name="triangle-alert" size="s" />
            {e.text}
          </p>
        ))}
    </div>
  );
}
