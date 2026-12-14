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
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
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
      <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
        <Loader2 className="size-3 animate-spin" />
        Processing...
      </span>
    );
  }
  if (isSuccess) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-success">
        <CheckCircle className="size-3" />
        {successMessage ?? "Completed"}
      </span>
    );
  }
  if (isError) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-danger">
        <AlertTriangle className="size-3" />
        {error?.message ?? "Failed"}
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
      <Card>
        <CardHeader>
          <CardTitle>Data Actions</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {/* Trigger Backfill */}
            <div className="flex flex-col gap-2">
              <Button
                variant="outline"
                className={cn(
                  "justify-start gap-2",
                  backfill.isPending && "pointer-events-none opacity-70",
                )}
                onClick={() => setBackfillDialogOpen(true)}
                disabled={backfill.isPending}
              >
                {backfill.isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Download className="size-4" />
                )}
                Trigger Backfill
              </Button>
              <p className="text-xs text-muted-foreground">
                Fetch all historical candle data
              </p>
              <MutationStatus
                isPending={backfill.isPending}
                isSuccess={backfill.isSuccess}
                isError={backfill.isError}
                error={backfill.error}
                successMessage="Backfill started"
              />
            </div>

            {/* Collect Latest */}
            <div className="flex flex-col gap-2">
              <Button
                variant="outline"
                className={cn(
                  "justify-start gap-2",
                  collect.isPending && "pointer-events-none opacity-70",
                )}
                onClick={() => collect.mutate()}
                disabled={collect.isPending}
              >
                {collect.isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <RefreshCw className="size-4" />
                )}
                Collect Latest
              </Button>
              <p className="text-xs text-muted-foreground">
                Incremental data collection
              </p>
              <MutationStatus
                isPending={collect.isPending}
                isSuccess={collect.isSuccess}
                isError={collect.isError}
                error={collect.error}
                successMessage="Collection complete"
              />
            </div>

            {/* Recompute Indicators */}
            <div className="flex flex-col gap-2">
              <Button
                variant="outline"
                className={cn(
                  "justify-start gap-2",
                  compute.isPending && "pointer-events-none opacity-70",
                )}
                onClick={() => compute.mutate()}
                disabled={compute.isPending}
              >
                {compute.isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Calculator className="size-4" />
                )}
                Recompute Indicators
              </Button>
              <p className="text-xs text-muted-foreground">
                Recompute from stored candles
              </p>
              <MutationStatus
                isPending={compute.isPending}
                isSuccess={compute.isSuccess}
                isError={compute.isError}
                error={compute.error}
                successMessage="Indicators recomputed"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Backfill Confirmation Dialog */}
      <Dialog open={backfillDialogOpen} onOpenChange={setBackfillDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm Backfill</DialogTitle>
            <DialogDescription>
              This will fetch all historical candle data from Binance. This
              operation may take several minutes and use significant API quota.
              Are you sure you want to proceed?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose
              render={<Button variant="outline" />}
            >
              Cancel
            </DialogClose>
            <Button onClick={handleBackfillConfirm}>
              Start Backfill
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
