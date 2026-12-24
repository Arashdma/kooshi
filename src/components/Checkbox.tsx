interface Props {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}
export function Checkbox({ label, checked, onChange }: Props) {
  return (
    <label className="flex min-h-9 w-fit cursor-pointer items-center gap-2.5">
      <input
        type="checkbox"
        className="size-5 accent-amber"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      {label}
    </label>
  );
}
