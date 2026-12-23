"use client";

import { Autocomplete as AutocompletePrimitive } from "@base-ui/react";
import { cn } from "cn";

import { InputGroupInput } from "@/components/ui/input-group";

// Base UI's Autocomplete shares its list/popup parts with Combobox, so the styled wrappers
// are reused; only Root, Input and Item differ. Unlike Combobox its value is the input text,
// which is what a search box wants (free text stays valid, nothing is "selected").
export {
  ComboboxContent as AutocompleteContent,
  ComboboxList as AutocompleteList,
  ComboboxGroup as AutocompleteGroup,
  ComboboxLabel as AutocompleteLabel,
  ComboboxCollection as AutocompleteCollection,
  ComboboxEmpty as AutocompleteEmpty,
} from "@/components/ui/combobox";

const Autocomplete = AutocompletePrimitive.Root;

// className goes on the Base UI part: it may be a function of state, which it resolves and
// merges into the rendered input.
function AutocompleteInput(props: AutocompletePrimitive.Input.Props) {
  return (
    <AutocompletePrimitive.Input
      render={<InputGroupInput />}
      data-slot="autocomplete-input"
      {...props}
    />
  );
}

function AutocompleteItem({ className, ...props }: AutocompletePrimitive.Item.Props) {
  return (
    <AutocompletePrimitive.Item
      data-slot="autocomplete-item"
      className={cn(
        "relative flex w-full cursor-default items-center gap-2 rounded-md px-2 py-1.5 text-sm outline-hidden select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground data-disabled:pointer-events-none data-disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

export { Autocomplete, AutocompleteInput, AutocompleteItem };
