"use client";

import { useState } from "react";
import { cn } from "cn";
import {
  Download,
  RefreshCw,
  Calculator,
  Loader2,
  CheckCircle,
  AlertTriangle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog";
import {
  useTriggerBackfill,
  useTriggerCollect,
  useTriggerComputeIndicators,
} from "../hooks/use-system";

function MutationStatus({
  isPending,
  isSuccess,
  isError,
  error,
  successMessage,
}: {
  isPending: boolean;
  isSuccess: boolean;
  isError: boolean;
  error: Error | null;
  successMessage?: string;
}) {
  if (isPending) {
    return (
      <span className="inline-flex items-center gap-1 text-metadata text-muted-foreground">
        <Loader2 className="size-3 animate-spin" /> Processing...
      </span>
    );
  }
  if (isSuccess) {
    return (
      <span className="inline-flex items-center gap-1 text-metadata text-success">
        <CheckCircle className="size-3" /> {successMessage ?? "Completed"}
      </span>
    );
  }
  if (isError) {
    return (
      <span className="inline-flex items-center gap-1 text-metadata text-danger">
        <AlertTriangle className="size-3" /> {error?.message ?? "Failed"}
      </span>
    );
  }
  return null;
}

export function DataActionsPanel() {
  const [backfillDialogOpen, setBackfillDialogOpen] = useState(false);

  const backfill = useTriggerBackfill();
  const collect = useTriggerCollect();
  const compute = useTriggerComputeIndicators();

  function handleBackfillConfirm() {
    setBackfillDialogOpen(false);
    backfill.mutate();
  }

  return (
    <>
      <div className="rounded-md border border-border bg-card p-3 space-y-2">
        <span className="text-metadata font-medium uppercase tracking-wider text-muted-foreground">Data Actions</span>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {/* Backfill */}
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className={cn("h-7 text-caption gap-1.5", backfill.isPending && "pointer-events-none opacity-70")}
              onClick={() => setBackfillDialogOpen(true)}
              disabled={backfill.isPending}
            >
              {backfill.isPending ? <Loader2 className="size-3 animate-spin" /> : <Download className="size-3" />}
              Backfill
            </Button>
            <MutationStatus isPending={backfill.isPending} isSuccess={backfill.isSuccess} isError={backfill.isError} error={backfill.error} successMessage="Started" />
          </div>

          {/* Collect */}
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className={cn("h-7 text-caption gap-1.5", collect.isPending && "pointer-events-none opacity-70")}
              onClick={() => collect.mutate()}
              disabled={collect.isPending}
            >
              {collect.isPending ? <Loader2 className="size-3 animate-spin" /> : <RefreshCw className="size-3" />}
              Collect Latest
            </Button>
            <MutationStatus isPending={collect.isPending} isSuccess={collect.isSuccess} isError={collect.isError} error={collect.error} successMessage="Done" />
          </div>

          {/* Recompute */}
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className={cn("h-7 text-caption gap-1.5", compute.isPending && "pointer-events-none opacity-70")}
              onClick={() => compute.mutate()}
              disabled={compute.isPending}
            >
              {compute.isPending ? <Loader2 className="size-3 animate-spin" /> : <Calculator className="size-3" />}
              Recompute
            </Button>
            <MutationStatus isPending={compute.isPending} isSuccess={compute.isSuccess} isError={compute.isError} error={compute.error} successMessage="Done" />
          </div>
        </div>
      </div>

      <Dialog open={backfillDialogOpen} onOpenChange={setBackfillDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm Backfill</DialogTitle>
            <DialogDescription>
              This will fetch all historical candle data from Binance. This may take several minutes.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" size="sm" />}>Cancel</DialogClose>
            <Button size="sm" onClick={handleBackfillConfirm}>Start Backfill</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
