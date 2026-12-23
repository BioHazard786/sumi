import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/** Tooltip for a reader control: `children` is the control itself, `label` names it and its key. */
export const Tip = ({ label, children }: { label: string; children: React.ReactElement }) => (
  <Tooltip>
    <TooltipTrigger render={children} />
    <TooltipContent side="bottom">{label}</TooltipContent>
  </Tooltip>
);
