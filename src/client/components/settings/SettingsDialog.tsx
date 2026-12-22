import { Settings } from "lucide-react";
import { Button } from "@/client/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@/client/components/ui/dialog";
import { Label } from "@/client/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/client/components/ui/select";
import { THEME_OPTIONS, parseThemeChoice } from "@/client/lib/palette";
import { useTheme } from "@/client/lib/themeContext";

declare global {
  interface Window {
    // Which build is running, set by a host that has one to show, before the client bundle loads.
    PROSPECTOR_VERSION?: string;
  }
}

function Swatches({ colors }: { colors: readonly string[] }) {
  return (
    <span className="flex gap-1" aria-hidden="true">
      {colors.map((c) => (
        <span
          key={c}
          className="size-[18px] rounded-full border border-foreground/30"
          style={{ backgroundColor: c }}
        />
      ))}
    </span>
  );
}

// Header button plus modal for the app's settings. For now the only setting is the theme,
// stored per device and applied straight away.
export function SettingsDialog() {
  const [theme, chooseTheme] = useTheme();
  const choose = (value: string) => void chooseTheme(parseThemeChoice(value));

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" size="icon-sm" aria-label="Settings">
          <Settings />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>Settings</DialogTitle>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="settings-theme">Theme</Label>
          <Select value={theme} onValueChange={choose}>
            <SelectTrigger id="settings-theme" className="h-11 w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {THEME_OPTIONS.map((o) => (
                <SelectItem key={o.id} value={o.id}>
                  <Swatches colors={o.swatches} />
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {window.PROSPECTOR_VERSION && (
          <p className="text-muted-foreground text-xs">Version {window.PROSPECTOR_VERSION}</p>
        )}
        <div className="flex items-center justify-between gap-2">
          <span className="text-muted-foreground text-xs">Saved on this device</span>
          <DialogClose asChild>
            <Button>Done</Button>
          </DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}
