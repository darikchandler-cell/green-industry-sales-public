'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { 
  X, 
  Sparkles,
  TrendingUp,
  ArrowRightLeft,
  Lightbulb,
  Target,
  AlertCircle,
} from 'lucide-react';

interface AISummaryData {
  period: { from: string; to: string };
  whatHappened: string;
  keyChanges: string;
  opportunities: string;
  recommendations: string;
}

interface AISummaryPanelProps {
  data: AISummaryData | null;
  loading: boolean;
  error: string | null;
  onClose: () => void;
  onRetry: () => void;
}

function SectionCard({ 
  icon: Icon, 
  title, 
  content, 
  gradient 
}: { 
  icon: React.ElementType; 
  title: string; 
  content: string;
  gradient: string;
}) {
  return (
    <div className="p-4 rounded-xl border bg-card/50 backdrop-blur-sm hover:shadow-md transition-shadow">
      <div className="flex items-start gap-3">
        <div className={`p-2 rounded-lg ${gradient} flex-shrink-0`}>
          <Icon className="h-4 w-4 text-white" />
        </div>
        <div className="flex-1 min-w-0">
          <h4 className="font-semibold text-sm mb-2">{title}</h4>
          <p className="text-sm text-muted-foreground leading-relaxed">{content}</p>
        </div>
      </div>
    </div>
  );
}

export function AISummaryPanel({ data, loading, error, onClose, onRetry }: AISummaryPanelProps) {
  if (loading) {
    return (
      <Card className="border-0 shadow-lg bg-gradient-to-br from-violet-50/50 to-purple-50/50 dark:from-violet-950/20 dark:to-purple-950/20 overflow-hidden">
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <CardTitle className="text-lg font-semibold flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-gradient-to-br from-violet-500 to-purple-600">
              <Sparkles className="h-4 w-4 text-white animate-pulse" />
            </div>
            AI Business Summary
          </CardTitle>
          <Button variant="ghost" size="sm" onClick={onClose} className="h-8 w-8 p-0">
            <X className="h-4 w-4" />
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-3 text-sm text-muted-foreground">
            <div className="animate-spin h-4 w-4 border-2 border-violet-500 border-t-transparent rounded-full" />
            Analyzing your business metrics...
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-28 rounded-xl" />
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  if (error) {
    return (
      <Card className="border-0 shadow-lg border-l-4 border-l-red-500 bg-red-50/50 dark:bg-red-950/20">
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <CardTitle className="text-lg font-semibold flex items-center gap-2 text-red-700 dark:text-red-400">
            <AlertCircle className="h-5 w-5" />
            Summary Generation Failed
          </CardTitle>
          <Button variant="ghost" size="sm" onClick={onClose} className="h-8 w-8 p-0">
            <X className="h-4 w-4" />
          </Button>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-red-600 dark:text-red-400 mb-4">{error}</p>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={onRetry}>
              Try Again
            </Button>
            <Button variant="ghost" size="sm" onClick={onClose}>
              Dismiss
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!data) return null;

  return (
    <Card className="border-0 shadow-lg bg-gradient-to-br from-violet-50/50 to-purple-50/50 dark:from-violet-950/20 dark:to-purple-950/20 overflow-hidden">
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="text-lg font-semibold flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-gradient-to-br from-violet-500 to-purple-600">
            <Sparkles className="h-4 w-4 text-white" />
          </div>
          AI Business Summary
          <span className="text-xs font-normal text-muted-foreground ml-2">
            {data.period.from} to {data.period.to}
          </span>
        </CardTitle>
        <Button variant="ghost" size="sm" onClick={onClose} className="h-8 w-8 p-0">
          <X className="h-4 w-4" />
        </Button>
      </CardHeader>
      <CardContent>
        <div className="grid gap-3 sm:grid-cols-2">
          <SectionCard
            icon={TrendingUp}
            title="What Happened"
            content={data.whatHappened}
            gradient="bg-gradient-to-br from-emerald-500 to-teal-500"
          />
          <SectionCard
            icon={ArrowRightLeft}
            title="Key Changes"
            content={data.keyChanges}
            gradient="bg-gradient-to-br from-amber-500 to-orange-500"
          />
          <SectionCard
            icon={Lightbulb}
            title="Opportunities"
            content={data.opportunities}
            gradient="bg-gradient-to-br from-emerald-500 to-teal-500"
          />
          <SectionCard
            icon={Target}
            title="Recommendations"
            content={data.recommendations}
            gradient="bg-gradient-to-br from-violet-500 to-purple-500"
          />
        </div>
      </CardContent>
    </Card>
  );
}



