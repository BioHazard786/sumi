import { setPref, type Prefs } from "@/lib/settings";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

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
      value={[String(value)]}
      onValueChange={([v]) => {
        const hit = options.find(([o]) => String(o) === v);
        if (hit) setPref(k, hit[0]);
      }}
    >
      {options.map(([o, label]) => (
        <ToggleGroupItem key={String(o)} value={String(o)}>
          {label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
