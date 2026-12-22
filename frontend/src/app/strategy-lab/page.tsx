"use client";

import { PageHeader } from "@/components/layout/page-header";
import { ForwardPaperChart } from "@/features/strategies/components/forward-paper-chart";
import {
  ActiveStrategyCard, CandidatesCard, EdgeStudyCard, SectionLinks, TrialMeters,
} from "@/features/strategies/components/discovery";
import { useStrategyConfig } from "@/features/strategies/hooks/use-strategies";

export default function StrategyLabPage() {
  const cfg = useStrategyConfig();
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Khám phá chiến lược"
        subtitle="Chiến lược đang chạy thử PAPER, tiến độ đánh giá và các ứng viên AI đang thử nghiệm."
        actions={<TrialMeters />}
      />
      <div className="fx-grid-top">
        <ActiveStrategyCard />
        <ForwardPaperChart />
      </div>
      <div className="fx-grid-bottom">
        <CandidatesCard />
        <EdgeStudyCard activeVersion={cfg.data?.version} />
      </div>
      <SectionLinks />
    </div>
  );
}
