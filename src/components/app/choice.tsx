import { setPref, type Prefs } from "@/lib/settings";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

// Prefixed: a toggle can't show an empty value ("" is "any" in several prefs) as pressed.
const id = (o: unknown) => `=${String(o)}`;

/** One preference as a row of toggles; writes straight to Dexie. */
export function Choice<K extends keyof Prefs>({
  k,
  value,
  options,
}: {
  k: K;
  value: Prefs[K];
  options: readonly [Prefs[K], string][];
}) {
  return (
    <ToggleGroup
      variant="outline"
      spacing={0}
      aria-label={k}
      value={[id(value)]}
      onValueChange={([v]) => {
        const hit = options.find(([o]) => id(o) === v);
        if (hit) setPref(k, hit[0]);
      }}
    >
      {options.map(([o, label]) => (
        <ToggleGroupItem key={id(o)} value={id(o)}>
          {label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
