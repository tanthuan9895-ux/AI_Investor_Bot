/**
 * Vietnamese rendering of the English sentences the learning engine writes
 * (cost analysis answers, edge study summary, proposal texts, limitations).
 * Numbers are only re-formatted (Vietnamese decimals), never recomputed.
 * Text that matches no known template is returned unchanged.
 */

import { money } from "@/lib/num";
import { coinBase } from "@/lib/trading-labels";
import { describeOverrides, parseOverrideText } from "./labels";

/** "0.223272" → "0,22"; "100000" → "100.000"; "None" → "—" */
export function n(x: string | number | null | undefined, maxD = 2): string {
  if (x == null || x === "None" || x === "") return "—";
  const v = typeof x === "number" ? x : Number(String(x).replace(/,/g, ""));
  if (!Number.isFinite(v)) return String(x);
  const s = String(x);
  const dec = s.includes(".") ? s.split(".")[1].length : 0;
  return money(v, { sign: false, d: Math.min(dec, maxD) });
}

const coin = (s: string) => coinBase(s.trim().replace(/^'|'$/g, ""));
const listItems = (s: string) => s.split(",").map((x) => x.trim().replace(/^'|'$/g, "")).filter(Boolean);

export const BREAK_EVEN: Record<string, string> = {
  NO_GROSS_EDGE: "không có lợi thế ngay cả trước phí",
  EDGE_LOST_AT_BASE_COSTS: "mất lợi thế ở mức chi phí cơ bản",
  EDGE_SURVIVES_BASE_COSTS: "còn lợi thế sau chi phí cơ bản",
};

export const EDGE_VERDICT: Record<string, string> = {
  NO_EDGE_AFTER_COSTS: "không có lợi thế sau phí",
  EDGE_BELOW_COSTS: "có lợi thế nhưng nhỏ hơn chi phí",
  EDGE_COVERS_COSTS: "lợi thế vượt chi phí",
  UNCLEAR: "chưa rõ",
};

const GROSS_VERDICT: Record<string, string> = {
  NO_GROSS_EDGE: "không có lợi thế trước phí",
  CONSUMED: "chi phí ăn hết lời gộp",
  PARTLY_CONSUMED: "chi phí ăn một phần lớn lời gộp",
  MINOR: "chi phí nhỏ",
};
export const grossVerdictLabel = (v: string) => GROSS_VERDICT[v] ?? v;

const SOURCE_SHORT: Record<string, string> = { BACKTEST: "backtest", PAPER: "giả lập" };

/** Whole sentences written verbatim by the backend. */
const EXACT: Record<string, string> = {
  // proposal titles
  "Experiment: reduce cost per unit of risk": "Thí nghiệm: giảm chi phí trên mỗi đơn vị rủi ro",
  "Experiment: re-examine signal edge before costs": "Thí nghiệm: xem lại lợi thế của tín hiệu trước phí",
  "Experiment: minimum volume filter": "Thí nghiệm: lọc theo khối lượng tối thiểu",
  "Calibrate per-symbol fallback spread": "Hiệu chỉnh chênh lệch giá mặc định theo từng coin",
  // proposal descriptions / changes / validation
  "Costs consume or exceed gross profit.": "Chi phí ăn hết hoặc vượt lời gộp.",
  "With 1.5xATR(1h) stops, a round trip costs a large fraction of 1R.":
    "Với dừng lỗ 1,5 × ATR (1h), mỗi lượt mua–bán tốn một phần lớn của 1R.",
  "A variant with wider stops (fewer, larger moves per unit of cost) should be tested as a NEW strategy version.":
    "Nên thử một biến thể dừng lỗ rộng hơn (ít lệnh hơn, biên độ lớn hơn trên mỗi đơn vị chi phí) dưới dạng một phiên bản chiến lược MỚI.",
  "Create a candidate version with stop = 2.5 x ATR(4h) and the same R:R; do not modify the active version.":
    "Tạo phiên bản ứng viên với dừng lỗ = 2,5 × ATR (4h), giữ nguyên tỉ lệ lời/rủi ro; không sửa phiên bản đang chạy.",
  "Backtest the candidate on all 4 symbols over the same period under NORMAL and CONSERVATIVE costs, then rolling walk-forward (3m train / 1m test).":
    "Backtest ứng viên trên cả 4 coin cùng giai đoạn với chi phí thông thường và thận trọng, sau đó chạy walk-forward cuốn chiếu (học 3 tháng / kiểm tra 1 tháng).",
  "Accept only if pooled out-of-sample expectancy after CONSERVATIVE costs is > 0 with >= 100 OOS trades, and it beats the current version's OOS expectancy.":
    "Chỉ chấp nhận nếu kỳ vọng ngoài mẫu gộp sau phí thận trọng > 0 với ít nhất 100 lệnh ngoài mẫu, và tốt hơn kỳ vọng ngoài mẫu của phiên bản hiện tại.",
  "Keep paper trading the current version for observation only; study entry conditions (trend filter, pullback depth) in a research notebook / candidate version.":
    "Tiếp tục giao dịch giả lập phiên bản hiện tại chỉ để quan sát; nghiên cứu điều kiện vào lệnh (bộ lọc xu hướng, độ sâu điểm hồi) trong sổ nghiên cứu hoặc phiên bản ứng viên.",
  "Any candidate must show positive NO_COSTS and CONSERVATIVE expectancy in a walk-forward OOS test on each symbol separately before paper deployment.":
    "Mọi ứng viên phải có kỳ vọng dương cả khi không tính phí lẫn khi tính phí thận trọng, trong kiểm tra walk-forward ngoài mẫu trên từng coin riêng, trước khi đưa vào giao dịch giả lập.",
  "Compare backtest cost-per-trade with paper cost-per-trade on the same symbols after calibration; differences should shrink.":
    "Sau khi hiệu chỉnh, so sánh chi phí mỗi lệnh của backtest với giao dịch giả lập trên cùng coin; chênh lệch phải thu hẹp lại.",
  "Low-volume entries show worse net expectancy than high-volume entries.":
    "Lệnh vào lúc khối lượng thấp có kỳ vọng ròng kém hơn lệnh vào lúc khối lượng cao.",
  "Candidate version skipping entries in the lowest volume tercile.":
    "Phiên bản ứng viên bỏ qua các lệnh vào ở nhóm một phần ba khối lượng thấp nhất.",
  "Walk-forward OOS comparison of candidate vs current; require improvement in expectancy after CONSERVATIVE costs with >= 100 OOS trades.":
    "So sánh walk-forward ngoài mẫu giữa ứng viên và phiên bản hiện tại; yêu cầu kỳ vọng sau phí thận trọng tốt hơn với ít nhất 100 lệnh ngoài mẫu.",
  "Re-run paper and backtests with the cap; compare cost per trade and expectancy over >= 50 trades per symbol.":
    "Chạy lại giả lập và backtest với mức trần; so sánh chi phí mỗi lệnh và kỳ vọng trên ít nhất 50 lệnh mỗi coin.",
  "Review it and decide whether to adopt it as a new strategy version.":
    "Hãy xem xét và quyết định có áp dụng thành phiên bản chiến lược mới hay không.",
  "Owner decision.": "Do bạn quyết định.",
  "If adopted: a new owner version, then >= 30 days of forward paper trading before any further step.":
    "Nếu áp dụng: tạo phiên bản mới do bạn sở hữu, rồi giao dịch giả lập ít nhất 30 ngày trước mọi bước tiếp theo.",
  "Backtests use spot candles and assumed historical spreads.": "Backtest dùng nến giao ngay và chênh lệch giá lịch sử giả định.",
  "Past regimes may not repeat.": "Trạng thái thị trường trong quá khứ có thể không lặp lại.",
  // review notes
  "Backtest experiment only; adopting a strategy needs the owner.":
    "Chỉ là thí nghiệm backtest; áp dụng chiến lược cần bạn quyết định.",
  // insight answers without numbers
  "No cost data yet.": "Chưa có dữ liệu chi phí.",
  "No priced trades yet.": "Chưa có lệnh nào được tính chi phí.",
  "Costs consume less than all of gross profit everywhere.": "Ở mọi nơi, chi phí đều nhỏ hơn toàn bộ lời gộp.",
  "Typical strategy position sizes stay below it.": "Quy mô lệnh thông thường của chiến lược nằm dưới mức này.",
  // limitations
  "Gross is measured at mid/reference prices; NO_GROSS_EDGE means the signal loses before any cost.":
    "Lời gộp tính theo giá giữa/giá tham chiếu; “không có lợi thế trước phí” nghĩa là tín hiệu đã lỗ trước khi tính bất kỳ chi phí nào.",
  "The specific stop multiple is a hypothesis, not an optimized value.":
    "Hệ số dừng lỗ cụ thể là một giả thuyết, không phải giá trị đã tối ưu.",
  "Backtest costs use ASSUMED spread/slippage and unconfirmed fee rates.":
    "Chi phí backtest dùng chênh lệch giá và trượt giá giả định, mức phí chưa được xác nhận.",
  "In-sample full-period backtests; see walk-forward runs for out-of-sample.":
    "Backtest trong mẫu trên toàn giai đoạn; xem các lần walk-forward để có kết quả ngoài mẫu.",
  "Backtest spread/slippage are ASSUMED fallbacks (identical bps for every symbol); per-symbol differences in backtest cost bps come from fees and the impact model only.":
    "Chênh lệch giá và trượt giá trong backtest là giá trị mặc định giả định (như nhau cho mọi coin); khác biệt chi phí giữa các coin chỉ đến từ phí và mô hình tác động giá.",
  "Cost in R depends on stop distance (ATR), so it mixes cost and volatility.":
    "Chi phí tính theo R phụ thuộc khoảng dừng lỗ (ATR), nên lẫn cả chi phí và độ biến động.",
  "Observed spreads cover only the period since snapshot recording started.":
    "Chênh lệch giá quan sát chỉ có từ khi bắt đầu ghi sổ lệnh.",
  "No priced trades and no order book snapshots recorded.": "Chưa có lệnh được tính chi phí và chưa ghi được sổ lệnh nào.",
  "Only OBSERVED order books can show slippage conditions; backtest slippage is an assumed constant.":
    "Chỉ sổ lệnh quan sát thực mới cho thấy điều kiện trượt giá; trượt giá trong backtest là hằng số giả định.",
  "Snapshots in the same hour share one set of closed-candle conditions, so independent observations = distinct (symbol, hour) windows.":
    "Các lần ghi trong cùng một giờ có chung điều kiện nến, nên số quan sát độc lập = số cặp (coin, giờ) khác nhau.",
  "Terciles are within each symbol, from 1h candles closed at the snapshot time.":
    "Chia ba nhóm trong từng coin, theo nến 1 giờ đã đóng tại thời điểm ghi.",
  "Snapshots are 5 minutes apart and consecutive ones are not independent; t-statistics overstate certainty.":
    "Các lần ghi cách nhau 5 phút và không độc lập; thống kê t làm kết quả có vẻ chắc chắn hơn thực tế.",
  "Backtest trades use ASSUMED spread/slippage, so volume affects their cost only through the impact model; the comparison mostly reflects the signal's edge.":
    "Lệnh backtest dùng chênh lệch giá và trượt giá giả định, nên khối lượng chỉ ảnh hưởng chi phí qua mô hình tác động giá; phép so sánh chủ yếu phản ánh lợi thế của tín hiệu.",
  "Terciles are within each symbol.": "Chia ba nhóm trong từng coin.",
  "Only the top 50 levels are recorded: larger orders are reported as beyond visible depth, not priced.":
    "Chỉ ghi 50 mức giá đầu sổ lệnh: lệnh lớn hơn được báo là vượt độ sâu hiển thị, không định giá được.",
  "Visible depth understates true liquidity (hidden/replenishing orders) and ignores the impact of the order itself on later quotes.":
    "Độ sâu hiển thị thấp hơn thanh khoản thực (lệnh ẩn, lệnh bổ sung) và bỏ qua tác động của chính lệnh lên giá sau đó.",
  "Based on order book snapshots only; confidence reflects their span and count.":
    "Chỉ dựa trên dữ liệu sổ lệnh; độ tin cậy phụ thuộc thời gian và số lần ghi.",
  "Development period only (holdout excluded).": "Chỉ giai đoạn phát triển (không gồm dữ liệu niêm phong).",
  "Forward returns are close-to-close at fixed horizons, not the strategy's stop/target exits.":
    "Lợi nhuận tính từ giá đóng cửa đến giá đóng cửa sau một khoảng cố định, không theo điểm dừng lỗ/chốt lời của chiến lược.",
  // edge study method
  "20 random same-direction controls within +-15 days; weekly means, 4-week block bootstrap, 95% interval":
    "So với 20 lần vào lệnh ngẫu nhiên cùng hướng trong ±15 ngày; trung bình theo tuần, bootstrap khối 4 tuần, khoảng tin cậy 95%",
};

type Rule = [RegExp, (m: RegExpMatchArray) => string];

const RULES: Rule[] = [
  // ---- cost analysis answers ----
  [/^Per trade in R, (\w+) is the most expensive \((\S+) R per round trip\)\.\s*(?:By observed quoted spread, (\w+) is widest \((\S+) bps median\) and (\w+) tightest \((\S+) bps\)\.)?$/,
    (m) => `Tính theo R, ${coin(m[1])} có chi phí cao nhất (${n(m[2], 3)} R mỗi lượt mua–bán).`
      + (m[3] ? ` Theo chênh lệch giá quan sát, ${coin(m[3])} rộng nhất (trung vị ${n(m[4])} bps) và ${coin(m[5])} hẹp nhất (${n(m[6], 3)} bps).` : "")],
  [/^Observed slippage for a ([\d,]+) USDT market order: (.*?)\.\s*(?:Costliest UTC hours: \[(.*)\]\.)?$/,
    (m) => {
      const dims: Record<string, string> = { volatility: "biến động", volume: "khối lượng" };
      const parts = m[2].split(/;\s*/).map((p) => {
        const x = p.match(/^(\w+): HIGH (\S+) vs LOW (\S+) bps \(t=(\S+)\)$/);
        return x ? `${dims[x[1]] ?? x[1]} cao ${n(x[2])} so với thấp ${n(x[3])} bps (t = ${n(x[4])})` : p;
      });
      return `Trượt giá quan sát cho lệnh thị trường ${n(m[1])} USDT: ${parts.join("; ")}.`
        + (m[3] ? ` Giờ tốn kém nhất (UTC): ${listItems(m[3]).join(", ")}.` : "");
    }],
  [/^Not enough observed market conditions yet: (\d+) usable snapshots in (\d+) distinct hourly windows; need (\d+) windows\.$/,
    (m) => `Chưa đủ điều kiện thị trường quan sát: ${n(m[1])} lần ghi dùng được trong ${m[2]} khung giờ khác nhau; cần ${m[3]} khung giờ.`],
  [/^Market conditions observed so far are too uniform to form LOW\/HIGH groups of at least (\d+) snapshots\.$/,
    (m) => `Điều kiện thị trường quan sát được còn quá giống nhau để chia nhóm thấp/cao, mỗi nhóm ít nhất ${m[1]} lần ghi.`],
  [/^Net expectancy in the lowest-volume tercile is (\S+) R vs (\S+) R in the highest \(t=(\S+)\): low volume (looks worse|does not look worse)(, but the difference is not reliable)?\.$/,
    (m) => `Kỳ vọng ròng ở nhóm khối lượng thấp nhất là ${n(m[1], 3)} R so với ${n(m[2], 3)} R ở nhóm cao nhất (t = ${n(m[3])}): `
      + (m[4] === "looks worse" ? "khối lượng thấp có vẻ kém hơn" : "khối lượng thấp không có vẻ kém hơn")
      + (m[5] ? ", nhưng chênh lệch chưa đáng tin cậy." : ".")],
  [/^Not enough priced trades \((\d+); need (\d+)\)\.$/, (m) => `Chưa đủ lệnh được tính chi phí (${m[1]}; cần ${m[2]}).`],
  [/^Smallest reference size whose median slippage exceeds (\S+) bps \(or the visible 50-level book\): (.*?)\.\s*(?:Typical strategy position sizes (stay below it|reach that level on \[(.*)\])\.)?$/,
    (m) => {
      const items = m[2].split(/,\s*(?=[A-Z0-9]+USDT:)/).map((it) => {
        const x = it.match(/^(\w+): (> )?(\d+)$/);
        return x ? `${coin(x[1])}: ${x[2] ? "trên " : ""}${n(x[3])} USDT` : it;
      });
      const tail = !m[3] ? "" : m[3] === "stay below it"
        ? " Quy mô lệnh thông thường của chiến lược nằm dưới mức này."
        : ` Quy mô lệnh thông thường đã chạm mức này ở ${listItems(m[4] ?? "").map(coin).join(", ")}.`;
      return `Quy mô lệnh nhỏ nhất có trượt giá trung vị vượt ${n(m[1])} bps (hoặc vượt 50 mức sổ lệnh hiển thị): ${items.join(", ")}.${tail}`;
    }],
  [/^Not enough observed order books yet \((\d+)\)\.$/, (m) => `Chưa ghi đủ sổ lệnh (${m[1]}).`],
  [/^Profitable under CONSERVATIVE costs on (\d+)\/(\d+) symbols(?: \(\[(.*?)\]\))?\. Break-even status: (.*)\.$/,
    (m) => {
      const st = m[4].split(/,\s*/).map((p) => {
        const [s, v] = p.split("=");
        return `${coin(s)} ${BREAK_EVEN[v] ?? v}`;
      });
      const which = m[3] ? ` (${listItems(m[3]).map(coin).join(", ")})` : "";
      return `Có lời khi tính chi phí thận trọng trên ${m[1]}/${m[2]} coin${which}. Điểm hoà vốn: ${st.join("; ")}.`;
    }],
  [/^Costs wipe out or exceed gross profit on (\d+)\/(\d+) symbol-source pairs: \[(.*)\]\.$/,
    (m) => {
      const items = listItems(m[3]).map((it) => {
        const x = it.match(/^(\w+)\((\w+)\)$/);
        return x ? `${coin(x[1])} (${SOURCE_SHORT[x[2]] ?? x[2]})` : it;
      });
      return `Chi phí ăn hết hoặc vượt lời gộp ở ${m[1]}/${m[2]} cặp coin – nguồn dữ liệu: ${items.join(", ")}.`;
    }],
  // ---- edge study ----
  [/^Signal forward return minus random same-direction entries, by horizon: (.*)\. Round-trip cost (\S+) bps\.$/,
    (m) => {
      const parts = m[1].split(/,\s*(?=\d+h )/).map((p) => {
        const x = p.match(/^(\d+h) (\S+) bps \[(\S+), (\S+)\] -> (\w+)$/);
        return x ? `${x[1]}: ${n(x[2])} bps [${n(x[3])}; ${n(x[4])}] → ${EDGE_VERDICT[x[5]] ?? x[5]}` : p;
      });
      return `Lợi nhuận sau tín hiệu trừ đi lợi nhuận khi vào lệnh ngẫu nhiên cùng hướng, theo khung thời gian: ${parts.join("; ")}. Chi phí một lượt mua–bán ${n(m[2], 1)} bps.`;
    }],
  [/^Verdicts: \{(.*)\}$/,
    (m) => "Kết luận: " + m[1].split(/,\s*/).map((p) => {
      const x = p.match(/^'(\w+)': '(\w+)'$/);
      return x ? `${x[1]} ${EDGE_VERDICT[x[2]] ?? x[2]}` : p;
    }).join("; ") + "."],
  // ---- proposals ----
  [/^The strategy has no gross edge on \[(.*)\] even with zero costs; cost reduction alone cannot make it profitable there\.$/,
    (m) => `Chiến lược không có lợi thế trước phí trên ${listItems(m[1]).map(coin).join(", ")} kể cả khi chi phí bằng 0; chỉ giảm chi phí thì không thể có lời ở đó.`],
  [/^Observed spreads differ widely by symbol \(\{(.*)\}\); the single fallback half-spread used in backtests misstates costs for some symbols\.$/,
    (m) => {
      const items = Array.from(m[1].matchAll(/'(\w+)': (\S+?)(?:,|$)/g)).map((x) => `${coin(x[1])} ${n(x[2], 3)} bps`);
      return `Chênh lệch giá quan sát khác nhau nhiều giữa các coin (${items.join(", ")}); một mức chênh lệch mặc định chung trong backtest làm sai chi phí của một số coin.`;
    }],
  [/^Add per-symbol cost assumption sets calibrated from >= 2 weeks of snapshots \(e\.g\. (\w+) wider than BTC\/ETH\)\.$/,
    (m) => `Thêm bộ giả định chi phí riêng cho từng coin, hiệu chỉnh từ ít nhất 2 tuần dữ liệu sổ lệnh (ví dụ ${coin(m[1])} rộng hơn BTC/ETH).`],
  [/^Experiment: cap position notional on \[(.*)\]$/, (m) => `Thí nghiệm: giới hạn quy mô lệnh trên ${listItems(m[1]).map(coin).join(", ")}`],
  [/^Typical position sizes reach the size where observed slippage exceeds (\S+) bps\.$/,
    (m) => `Quy mô lệnh thông thường đã chạm mức có trượt giá quan sát vượt ${n(m[1])} bps.`],
  [/^Test a per-symbol notional cap below \[(.*)\] USDT\.$/, (m) => `Thử mức trần quy mô lệnh theo coin dưới ${listItems(m[1]).map((x) => n(x)).join(", ")} USDT.`],
  [/^Validated experiment #(\d+): rewrite strategy with (.*)$/,
    (m) => `Thí nghiệm #${m[1]} đã kiểm chứng: đổi chiến lược với ${overridesText(m[2])}`],
  [/^Candidate v(\d+) \(v(\d+) \+ (.*)\) beat the baseline on paired weekly tests in development and on the untouched holdout after CONSERVATIVE costs \(multiple-testing corrected\)\.$/,
    (m) => `Ứng viên v${m[1]} (v${m[2]} + ${overridesText(m[3])}) vượt chiến lược gốc trong kiểm định theo tuần ở giai đoạn phát triển và trên dữ liệu niêm phong chưa dùng, sau phí thận trọng (đã hiệu chỉnh cho nhiều lần thử).`],
  [/^Development: (\d+) trades, net (\S+)R, expectancy (\S+)R, weekly diff lower bound (\S+)R\. Holdout: (\d+) trades, net (\S+)R, weekly diff lower bound (\S+)R\.$/,
    (m) => `Giai đoạn phát triển: ${n(m[1])} lệnh, net ${n(m[2])}R, kỳ vọng ${n(m[3], 3)}R, cận dưới chênh lệch theo tuần ${n(m[4])}R. Dữ liệu niêm phong: ${n(m[5])} lệnh, net ${n(m[6])}R, cận dưới chênh lệch theo tuần ${n(m[7])}R.`],
  [/^(\d+) experiment\(s\) tried so far: the more variants are tried, the more likely one passes by chance\.$/,
    (m) => `Đã thử ${m[1]} thí nghiệm: càng thử nhiều biến thể, càng dễ có một biến thể đạt do ngẫu nhiên.`],
  [/^Strategy version of each run: (.*)$/,
    (m) => "Phiên bản chiến lược của từng lần chạy: " + m[1].split(/,\s*/).map((p) => {
      const [s, v] = p.split("=");
      return v ? `${coin(s)} ${v}` : p;
    }).join(", ")],
  [/^Confidence is LOW until snapshots span >= (\d+) days(; a short recording period covers few market regimes)?\.$/,
    (m) => `Độ tin cậy còn thấp cho đến khi dữ liệu sổ lệnh đủ ${m[1]} ngày${m[2] ? "; thời gian ghi ngắn chỉ bao gồm ít trạng thái thị trường" : ""}.`],
  [/^Experiment #(\d+): (\w+)$/,
    (m) => `Thí nghiệm #${m[1]}: ${({ VALIDATED: "đã kiểm chứng", REJECTED: "bị loại", INCONCLUSIVE: "chưa kết luận" } as Record<string, string>)[m[2]] ?? m[2]}`],
];

function overridesText(s: string): string {
  const o = parseOverrideText(s);
  return o ? describeOverrides(o).join(", ") : s;
}

function one(s: string): string | null {
  const t = s.trim();
  if (!t) return "";
  if (EXACT[t]) return EXACT[t];
  for (const [re, f] of RULES) {
    const m = t.match(re);
    if (m) return f(m);
  }
  return null;
}

/** Split into sentences at ". " followed by a capital letter (keeps "e.g." and decimals intact). */
const sentences = (s: string) => s.split(/(?<=[.)])\s+(?=[A-Z])/);

/** Translate one backend text. Unknown sentences are kept as written. */
export function vi(text: string | null | undefined): string {
  if (!text) return "";
  return text.split("\n").map((line) => {
    const whole = one(line);
    if (whole != null) return whole;
    return sentences(line).map((s) => one(s) ?? s).join(" ");
  }).join("\n");
}

/** True when vi() changed nothing (the text is shown in its original English). */
export const untranslated = (text: string | null | undefined) => !!text && vi(text) === text.trim();

/** Limitations arrive as a newline-separated string or a list. */
export function limitationsOf(l: string | string[] | null | undefined): string[] {
  if (!l) return [];
  const list = Array.isArray(l) ? l : l.split("\n");
  return list.map((x) => x.trim()).filter(Boolean).map(vi);
}
