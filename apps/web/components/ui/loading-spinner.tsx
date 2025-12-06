import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface LoadingSpinnerProps {
  className?: string;
  size?: number;
  text?: string;
  centered?: boolean;
  fullScreen?: boolean;
}

export function LoadingSpinner({
  className,
  size = 48,
  text,
  centered = true,
  fullScreen = false,
}: LoadingSpinnerProps) {
  const content = (
    <div className={cn("flex flex-col items-center justify-center gap-6", className)}>
      <div className="relative flex items-center justify-center">
        <div className="absolute inset-0 bg-primary/20 rounded-full blur-xl animate-pulse scale-150" />
        <div className="absolute inset-0 bg-primary/10 rounded-full animate-ping opacity-75" />
        <Loader2 className="relative animate-spin text-primary" size={size} />
      </div>
      {text && (
        <div className="flex flex-col items-center gap-2">
          <p className="text-muted-foreground text-lg font-medium animate-pulse">
            {text}
          </p>
          <div className="flex gap-1">
            <div className="h-2 w-2 bg-primary/40 rounded-full animate-bounce [animation-delay:-0.3s]" />
            <div className="h-2 w-2 bg-primary/40 rounded-full animate-bounce [animation-delay:-0.15s]" />
            <div className="h-2 w-2 bg-primary/40 rounded-full animate-bounce" />
          </div>
        </div>
      )}
    </div>
  );

  if (fullScreen) {
    return (
      <div className="fixed inset-0 z-50 flex h-screen w-screen items-center justify-center bg-background/80 backdrop-blur-sm">
        {content}
      </div>
    );
  }

  if (centered) {
    return (
      <div className="flex min-h-[70vh] w-full items-center justify-center p-8">
        {content}
      </div>
    );
  }

  return content;
}
