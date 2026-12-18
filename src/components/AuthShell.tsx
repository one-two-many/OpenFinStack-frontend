import type { ReactNode } from "react";
import { TrendingUp } from "lucide-react";

interface AuthShellProps {
  title: string;
  subtitle?: string;
  children: ReactNode;
}

/** Centered card used by the account-recovery pages (forgot / reset password). */
export default function AuthShell({ title, subtitle, children }: AuthShellProps) {
  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-8">
      <div className="w-full max-w-sm animate-fade-up">
        <div className="flex items-center gap-2.5 mb-10">
          <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-primary">
            <TrendingUp
              className="w-4 h-4 text-primary-foreground"
              strokeWidth={2.5}
            />
          </div>
          <span className="font-display text-lg font-bold text-foreground">
            OpenFinStack
          </span>
        </div>

        <div className="mb-8">
          <h2 className="font-display text-2xl font-bold text-foreground">
            {title}
          </h2>
          {subtitle && (
            <p className="text-muted-foreground text-sm mt-1.5">{subtitle}</p>
          )}
        </div>

        {children}
      </div>
    </div>
  );
}
