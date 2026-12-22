"use client";

import { useQuery } from "@tanstack/react-query";
import { Globe, Languages, Lock, ShieldCheck, Wallet } from "lucide-react";
import { ICON_STROKE } from "@/config/icons";
import { API_BASE_URL } from "@/config/api";
import { PageHeader } from "@/components/layout/page-header";
import { apiGet } from "@/lib/api/client";
import { money, pct } from "@/lib/num";
import { strategyLong } from "@/lib/strategy-label";
import { Bullets, Card, Failed, Rows } from "@/features/learning/components/ui";
import { MoreLink } from "./bits";

const S = ICON_STROKE;

interface Config {
  version: number;
  name: string;
  paper_equity: number | null;
  risk_per_trade_pct: number | null;
  max_position_pct: number | null;
  max_concurrent_positions: number | null;
  allow_short: boolean | null;
  maker_fee_pct: number | null;
  taker_fee_pct: number | null;
  slippage_pct: number | null;
  /** RS-1 short book as the strategy module applies it; null when the short book is off. */
  short_rules: {
    regime_symbol: string;
    regime_sma_length: number;
    sma_length: number;
    stop_window_days: number;
    min_stop_pct: number;
    target_r: number;
    max_days: number;
  } | null;
}

const p2 = (v: number | null | undefined) => (v == null ? "—" : pct(v, { d: 2, sign: false }));

function Head({ icon: Icon, title }: { icon: typeof Lock; title: string }) {
  return (
    <div className="fx-card-head" style={{ minHeight: 0, marginBottom: 8 }}>
      <div className="fx-label"><Icon size={16} strokeWidth={S} />{title}</div>
    </div>
  );
}

const Kv = ({ k, v }: { k: string; v: string }) => <div className="fx-kv"><span>{k}</span><span className="num text-right">{v}</span></div>;

export function SettingsView() {
  const q = useQuery({ queryKey: ["trading", "config", "full"], queryFn: () => apiGet<Config>("/api/trading/config") });
  const c = q.data;

  return (
    <>
      <PageHeader
        title="Cài đặt"
        subtitle="Các thiết lập hiện tại của bot, chỉ để xem. Thay đổi được làm qua phiên bản chiến lược mới hoặc file cấu hình máy chủ, và chỉ chủ sở hữu được làm."
      />

      <div className="fx-grid-top">
        <Card label="Giao dịch giả lập">
          <Head icon={Wallet} title="Giao dịch giả lập" />
          {q.isLoading ? <Rows n={7} h={36} /> : q.isError || !c ? <Failed what="cấu hình giao dịch" retry={() => q.refetch()} /> : (
            <>
              <Kv k="Chế độ" v="PAPER · vốn ảo, giá thật" />
              <Kv k="Chiến lược đang chạy" v={`v${c.version} · ${strategyLong(c.name)}`} />
              <Kv k="Vốn ảo ban đầu" v={c.paper_equity == null ? "—" : `${money(c.paper_equity, { sign: false })} USDT`} />
              <Kv k="Rủi ro mỗi lệnh" v={`${p2(c.risk_per_trade_pct)} vốn`} />
              <Kv k="Tối đa mỗi vị thế" v={`${p2(c.max_position_pct)} vốn`} />
              <Kv k="Vị thế mở cùng lúc" v={c.max_concurrent_positions == null ? "—" : `${c.max_concurrent_positions}`} />
              <Kv k="Lệnh Short giả định" v={c.allow_short == null ? "—" : c.allow_short ? "Bật" : "Tắt"} />
              <Kv k="Phí giả định (maker / taker)" v={`${p2(c.maker_fee_pct)} / ${p2(c.taker_fee_pct)}`} />
              <Kv k="Trượt giá giả định" v={p2(c.slippage_pct)} />
              {c.short_rules && (
                <>
                  <div className="fx-caption mt-4 mb-1">Luật Short giả định (RS-1)</div>
                  <Kv k="Chỉ khi thị trường giảm" v={`${c.short_rules.regime_symbol.replace("USDT", "")} đóng cửa ≤ SMA${c.short_rules.regime_sma_length} ngày`} />
                  <Kv k="Tín hiệu" v={`Hồi lên SMA${c.short_rules.sma_length} đang dốc xuống rồi thất bại`} />
                  <Kv k="Dừng lỗ" v={`Đỉnh cao nhất ${c.short_rules.stop_window_days} ngày, cách giá vào ít nhất ${p2(c.short_rules.min_stop_pct)}`} />
                  <Kv k="Chốt lời" v={`${c.short_rules.target_r.toLocaleString("vi-VN")}R`} />
                  <Kv k="Giữ tối đa" v={`${c.short_rules.max_days} ngày`} />
                </>
              )}
              <div className="mt-4"><MoreLink href="/strategy-lab/versions">Phiên bản chiến lược</MoreLink></div>
            </>
          )}
        </Card>

        <div className="flex flex-col gap-6">
          <Card label="Quy tắc an toàn">
            <Head icon={ShieldCheck} title="Quy tắc an toàn" />
            <Bullets items={[
              "Chỉ giao dịch giả lập (PAPER); không có chế độ tiền thật trong giao diện.",
              "Không gửi lệnh thật lên Binance và không xin quyền rút tiền.",
              "Giá và sổ lệnh lấy từ API công khai của Binance, không cần khóa API.",
              "AI được tự chạy thí nghiệm backtest; đổi chiến lược luôn do bạn quyết định.",
            ]} />
            <div className="mt-4"><MoreLink href="/strategy-lab/quality-gate">Xem kiểm tra mã nguồn</MoreLink></div>
          </Card>

          <Card label="Hiển thị">
            <Head icon={Languages} title="Hiển thị" />
            <Kv k="Ngôn ngữ" v="Tiếng Việt" />
            <Kv k="Giờ trên bảng điều khiển" v="UTC (giờ Việt Nam = UTC + 7)" />
            <Kv k="Định dạng số" v="1.234,56" />
            <Kv k="Đơn vị" v="USDT · R = mức rủi ro của 1 lệnh" />
          </Card>

          <Card label="Kết nối">
            <Head icon={Globe} title="Kết nối" />
            <Kv k="Địa chỉ API" v={API_BASE_URL} />
            <Kv k="Dữ liệu thị trường" v="Binance · công khai" />
            <p className="mt-3 text-[12px] leading-relaxed fx-muted">
              Thiết lập máy chủ nằm trong file .env và cần khởi động lại để có hiệu lực.
            </p>
          </Card>
        </div>
      </div>
    </>
  );
}
