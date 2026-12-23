import { EyeIcon, EyeSlashIcon } from "@phosphor-icons/react";
import { setPref, usePrefs } from "@/lib/settings";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/** Header switch for blurring every cover at once (Shift+H). Settings also offers "until hover". */
export function BlurToggle() {
  const { coverBlur } = usePrefs();
  const on = coverBlur === "always";
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="outline"
            size="icon"
            aria-pressed={on}
            aria-label={on ? "Unblur covers" : "Blur all covers"}
            onClick={() => setPref("coverBlur", on ? "off" : "always")}
            className="shrink-0"
          />
        }
      >
        {on ? <EyeSlashIcon /> : <EyeIcon />}
      </TooltipTrigger>
      <TooltipContent side="bottom">
        {on ? "Unblur covers (Shift+H)" : "Blur all covers (Shift+H)"}
      </TooltipContent>
    </Tooltip>
  );
}
