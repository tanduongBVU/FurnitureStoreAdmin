import { useState, useEffect, useMemo } from "react";
import api from "../../services/Api";
import "./Reports.css";

const formatPrice = (n) => Number(n || 0).toLocaleString("vi-VN") + " ₫";
const pad = (n) => String(n).padStart(2, "0");
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// Các mốc thời gian chọn nhanh → [từ ngày, đến ngày]
const PRESETS = [
  ["month", "Tháng này", () => { const t = new Date(); return [new Date(t.getFullYear(), t.getMonth(), 1), t]; }],
  ["lastMonth", "Tháng trước", () => { const t = new Date(); return [new Date(t.getFullYear(), t.getMonth() - 1, 1), new Date(t.getFullYear(), t.getMonth(), 0)]; }],
  ["quarter", "Quý này", () => { const t = new Date(); return [new Date(t.getFullYear(), Math.floor(t.getMonth() / 3) * 3, 1), t]; }],
  ["year", "Năm nay", () => { const t = new Date(); return [new Date(t.getFullYear(), 0, 1), t]; }],
  ["30d", "30 ngày qua", () => { const t = new Date(); const f = new Date(); f.setDate(f.getDate() - 29); return [f, t]; }],
];

// Nhãn trục biểu đồ theo cách nhóm
const periodLabel = (key, groupBy) => {
  if (groupBy === "month") { const [y, m] = key.split("-"); return `${m}/${y}`; }
  if (groupBy === "quarter") { const [y, q] = key.split("-"); return `${q} ${y}`; }
  const [, m, d] = key.split("-");
  return `${d}/${m}`;
};

const Reports = () => {
  const [tab, setTab] = useState("report"); // "report" | "costs"

  // ── Báo cáo ──
  const [preset, setPreset] = useState("month");
  const [from, setFrom] = useState(() => iso(PRESETS[0][2]()[0]));
  const [to, setTo] = useState(() => iso(new Date()));
  const [groupBy, setGroupBy] = useState("day");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    api.get("/Reports/revenue", { params: { from, to, groupBy } })
      .then(res => { if (!cancelled) setData(res.data); })
      .catch(() => { if (!cancelled) setError("Không tải được báo cáo. Kiểm tra Backend đang chạy và bạn đang đăng nhập bằng tài khoản Admin."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [from, to, groupBy]);

  const applyPreset = (key) => {
    const p = PRESETS.find(x => x[0] === key);
    const [f, t] = p[2]();
    setPreset(key);
    setFrom(iso(f));
    setTo(iso(t));
    // Khoảng ngắn → theo ngày; năm nay → theo tháng cho biểu đồ gọn
    setGroupBy(key === "year" ? "month" : "day");
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const res = await api.get("/Reports/export", { params: { from, to, groupBy }, responseType: "blob" });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement("a");
      a.href = url;
      a.download = `bao-cao-${from}-den-${to}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      alert("Xuất Excel thất bại. Vui lòng thử lại.");
    } finally {
      setExporting(false);
    }
  };

  // ── Giá vốn ──
  const [costs, setCosts] = useState([]);
  const [costsLoading, setCostsLoading] = useState(false);
  const [costSearch, setCostSearch] = useState("");
  const [edits, setEdits] = useState({});     // { [productId]: chuỗi đang gõ }
  const [savingId, setSavingId] = useState(null);
  const [savedId, setSavedId] = useState(null);

  useEffect(() => {
    if (tab !== "costs" || costs.length > 0) return;
    setCostsLoading(true);
    api.get("/Reports/costs")
      .then(res => setCosts(res.data))
      .catch(() => setCosts([]))
      .finally(() => setCostsLoading(false));
  }, [tab, costs.length]);

  const filteredCosts = useMemo(() => {
    const q = costSearch.trim().toLowerCase();
    return q ? costs.filter(p => p.name.toLowerCase().includes(q) || (p.category || "").toLowerCase().includes(q)) : costs;
  }, [costs, costSearch]);
  // Sản phẩm "thiếu giá vốn": không biến thể → chưa có giá vốn; có biến thể → có biến thể chưa có giá riêng mà cũng chưa có giá chung
  const needsCost = (p) => p.isActive && (
    (p.variants || []).length > 0
      ? p.variants.some(v => !v.costPrice && !p.costPrice)
      : !p.costPrice
  );
  const missingCount = costs.filter(needsCost).length;

  // key: "p12" (sản phẩm) hoặc "v5" (biến thể) — khoá ô đang gõ
  const saveCost = async (key, url, apply) => {
    const raw = edits[key];
    if (raw === undefined) return;
    const value = Number(raw);
    if (Number.isNaN(value) || value < 0) { alert("Giá vốn phải là số không âm."); return; }
    setSavingId(key);
    try {
      await api.put(url, { costPrice: value });
      apply(value);
      setEdits(prev => { const n = { ...prev }; delete n[key]; return n; });
      setSavedId(key);
      setTimeout(() => setSavedId(null), 1800);
    } catch (e) {
      alert(e?.response?.data?.message || "Lưu giá vốn thất bại.");
    } finally {
      setSavingId(null);
    }
  };
  const saveProductCost = (p) =>
    saveCost(`p${p.id}`, `/Reports/costs/${p.id}`, (value) =>
      setCosts(prev => prev.map(x => (x.id === p.id ? { ...x, costPrice: value } : x))));
  const saveVariantCost = (p, v) =>
    saveCost(`v${v.id}`, `/Reports/costs/variant/${v.id}`, (value) =>
      setCosts(prev => prev.map(x => (x.id === p.id
        ? { ...x, variants: x.variants.map(y => (y.id === v.id ? { ...y, costPrice: value } : y)) }
        : x))));

  // Một dòng nhập giá vốn (dùng cho cả sản phẩm và biến thể)
  const renderCostRow = ({ key, label, category, price, cost, off, child, tag, onSave }) => {
    const editing = edits[key] !== undefined;
    const current = editing ? Number(edits[key]) : cost;
    const margin = price > 0 && current > 0 ? ((price - current) / price) * 100 : null;
    return (
      <tr key={key} className={off ? "rp-off" : ""}>
        <td style={child ? { paddingLeft: 34 } : undefined}>
          {child ? "↳ " : ""}{label}
          {off && <span className="rp-tag">Đã ẩn</span>}
          {tag && <span className="rp-tag">{tag}</span>}
        </td>
        <td>{category}</td>
        <td>{price ? formatPrice(price) : "—"}</td>
        <td>
          <input
            type="number" min="0" step="1000" className="rp-cost-input"
            value={editing ? edits[key] : (cost || "")}
            placeholder="Chưa nhập"
            onChange={e => setEdits(prev => ({ ...prev, [key]: e.target.value }))}
            onKeyDown={e => e.key === "Enter" && onSave()}
          />
        </td>
        <td>{margin === null ? "—" : <span className={margin >= 0 ? "pos" : "neg"}>{margin.toFixed(1)}%</span>}</td>
        <td>
          {editing && <button className="rp-save" disabled={savingId === key} onClick={onSave}>{savingId === key ? "..." : "Lưu"}</button>}
          {!editing && savedId === key && <span className="pos">✓ Đã lưu</span>}
        </td>
      </tr>
    );
  };

  // ── Biểu đồ ──
  const series = data?.series || [];
  const maxVal = Math.max(1, ...series.map(s => s.revenue));
  const labelStep = Math.max(1, Math.ceil(series.length / 14));
  const totalCat = (data?.byCategory || []).reduce((s, c) => s + c.revenue, 0);

  return (
    <div className="rp">
      <div className="rp-head">
        <div>
          <h1>Báo cáo doanh thu và lợi nhuận</h1>
          <p>Chỉ tính đơn <strong>Hoàn thành</strong>, theo ngày đặt hàng. Doanh thu là số tiền khách thực trả (đã trừ giảm giá).</p>
        </div>
        <div className="rp-tabs">
          <button className={tab === "report" ? "active" : ""} onClick={() => setTab("report")}>📈 Báo cáo</button>
          <button className={tab === "costs" ? "active" : ""} onClick={() => setTab("costs")}>🏷️ Giá vốn sản phẩm</button>
        </div>
      </div>

      {tab === "report" && (
        <>
          {/* Bộ lọc */}
          <div className="rp-card rp-filter">
            <div className="rp-chips">
              {PRESETS.map(([key, label]) => (
                <button key={key} className={`rp-chip ${preset === key ? "active" : ""}`} onClick={() => applyPreset(key)}>{label}</button>
              ))}
            </div>
            <div className="rp-filter__row">
              <label>Từ <input type="date" value={from} max={to} onChange={e => { setFrom(e.target.value); setPreset("custom"); }} /></label>
              <label>Đến <input type="date" value={to} min={from} onChange={e => { setTo(e.target.value); setPreset("custom"); }} /></label>
              <div className="rp-seg">
                {[["day", "Theo ngày"], ["month", "Theo tháng"], ["quarter", "Theo quý"]].map(([k, l]) => (
                  <button key={k} className={groupBy === k ? "active" : ""} onClick={() => setGroupBy(k)}>{l}</button>
                ))}
              </div>
              <button className="rp-export" onClick={handleExport} disabled={exporting || loading}>
                {exporting ? "Đang xuất..." : "⬇ Xuất Excel"}
              </button>
            </div>
          </div>

          {error && <div className="rp-card rp-error">⚠️ {error}</div>}
          {loading && !data && <div className="rp-card rp-empty">Đang tải báo cáo...</div>}

          {data && (
            <>
              {data.missingCostLines > 0 && (
                <div className="rp-warn">
                  ⚠️ Có <strong>{data.missingCostLines}</strong> dòng hàng chưa có giá vốn nên lợi nhuận đang bị tính cao hơn thực tế.{" "}
                  <button onClick={() => setTab("costs")}>Nhập giá vốn →</button>
                </div>
              )}

              <div className="rp-kpis">
                <div className="rp-kpi"><span>Doanh thu</span><strong>{formatPrice(data.revenue)}</strong><em>{data.orderCount} đơn · {data.itemsSold} sản phẩm</em></div>
                <div className="rp-kpi"><span>Giá vốn</span><strong>{formatPrice(data.cost)}</strong><em>Tiền hàng đã bán ra</em></div>
                <div className={`rp-kpi ${data.profit >= 0 ? "rp-kpi--good" : "rp-kpi--bad"}`}><span>Lợi nhuận</span><strong>{formatPrice(data.profit)}</strong><em>Biên lợi nhuận {data.marginPercent}%</em></div>
                <div className="rp-kpi"><span>Giá trị đơn TB</span><strong>{formatPrice(data.averageOrder)}</strong><em>Đã giảm {formatPrice(data.discountTotal)}</em></div>
              </div>

              {/* Biểu đồ */}
              <div className="rp-card">
                <div className="rp-card__title">
                  <h2>Doanh thu và lợi nhuận theo thời gian</h2>
                  <div className="rp-legend"><i className="rev" /> Doanh thu <i className="pro" /> Lợi nhuận</div>
                </div>
                {data.orderCount === 0 ? (
                  <p className="rp-empty">Không có đơn hoàn thành nào trong khoảng thời gian này.</p>
                ) : (
                  <div className="rp-chart-scroll">
                    <div className="rp-chart" style={{ minWidth: Math.max(series.length * 22, 100) }}>
                      {series.map((s, i) => (
                        <div className="rp-col" key={s.key} title={`${periodLabel(s.key, groupBy)}\nDoanh thu: ${formatPrice(s.revenue)}\nGiá vốn: ${formatPrice(s.cost)}\nLợi nhuận: ${formatPrice(s.profit)}\n${s.orders} đơn`}>
                          <div className="rp-bars">
                            <div className="rp-bar rev" style={{ height: `${s.revenue > 0 ? Math.max(2, (s.revenue / maxVal) * 100) : 0}%` }} />
                            <div className="rp-bar pro" style={{ height: `${s.profit > 0 ? Math.max(2, (s.profit / maxVal) * 100) : 0}%` }} />
                          </div>
                          <span className="rp-xlabel">{i % labelStep === 0 ? periodLabel(s.key, groupBy) : ""}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="rp-two">
                {/* Theo danh mục */}
                <div className="rp-card">
                  <div className="rp-card__title"><h2>Theo danh mục</h2></div>
                  {data.byCategory.length === 0 ? <p className="rp-empty">Chưa có dữ liệu.</p> : (
                    <table className="rp-table">
                      <thead><tr><th>Danh mục</th><th>Doanh thu</th><th>Lợi nhuận</th><th>Tỉ trọng</th></tr></thead>
                      <tbody>
                        {data.byCategory.map(c => (
                          <tr key={c.key}>
                            <td>{c.name}</td>
                            <td>{formatPrice(c.revenue)}</td>
                            <td className={c.profit >= 0 ? "pos" : "neg"}>{formatPrice(c.profit)}</td>
                            <td>{totalCat > 0 ? ((c.revenue / totalCat) * 100).toFixed(1) : 0}%</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>

                {/* Theo hình thức thanh toán */}
                <div className="rp-card">
                  <div className="rp-card__title"><h2>Theo hình thức thanh toán</h2></div>
                  {data.byPayment.length === 0 ? <p className="rp-empty">Chưa có dữ liệu.</p> : (
                    <table className="rp-table">
                      <thead><tr><th>Hình thức</th><th>Số đơn</th><th>Doanh thu</th></tr></thead>
                      <tbody>
                        {data.byPayment.map(p => (
                          <tr key={p.key}><td>{p.name}</td><td>{p.orders}</td><td>{formatPrice(p.revenue)}</td></tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>

              {/* Top sản phẩm */}
              <div className="rp-card">
                <div className="rp-card__title"><h2>Top 10 sản phẩm theo doanh thu</h2><span className="rp-note">Danh sách đầy đủ có trong file Excel</span></div>
                {data.topProducts.length === 0 ? <p className="rp-empty">Chưa có dữ liệu.</p> : (
                  <div className="rp-table-wrap">
                    <table className="rp-table">
                      <thead><tr><th>#</th><th>Sản phẩm</th><th>Đã bán</th><th>Doanh thu</th><th>Giá vốn</th><th>Lợi nhuận</th></tr></thead>
                      <tbody>
                        {data.topProducts.map((p, i) => (
                          <tr key={p.key}>
                            <td>{i + 1}</td><td>{p.name}</td><td>{p.quantity}</td>
                            <td>{formatPrice(p.revenue)}</td><td>{formatPrice(p.cost)}</td>
                            <td className={p.profit >= 0 ? "pos" : "neg"}>{formatPrice(p.profit)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}
        </>
      )}

      {tab === "costs" && (
        <div className="rp-card">
          <div className="rp-card__title">
            <h2>Giá vốn sản phẩm</h2>
            <input className="rp-search" placeholder="Tìm sản phẩm hoặc danh mục..." value={costSearch} onChange={e => setCostSearch(e.target.value)} />
          </div>
          <p className="rp-note" style={{ marginBottom: 12 }}>
            Giá vốn là giá nhập 1 sản phẩm. Sản phẩm có biến thể thì nhập giá vốn RIÊNG cho từng biến thể (biến thể nào chưa nhập sẽ dùng "Giá vốn chung"). Khi nhập hàng bằng Phiếu nhập, Admin nhập giá nhập thì giá vốn tự cập nhật theo bình quân. Hệ thống ghi lại giá vốn tại thời điểm khách đặt hàng, nên đổi giá vốn chỉ ảnh hưởng đơn đặt sau này
            (đơn cũ chưa có giá vốn sẽ tạm dùng giá vốn hiện tại).{" "}
            {missingCount > 0 && <strong style={{ color: "#d97706" }}>Còn {missingCount} sản phẩm đang bán chưa nhập giá vốn.</strong>}
          </p>
          {costsLoading ? <p className="rp-empty">Đang tải...</p> : filteredCosts.length === 0 ? <p className="rp-empty">Không có sản phẩm.</p> : (
            <div className="rp-table-wrap">
              <table className="rp-table">
                <thead><tr><th>Sản phẩm</th><th>Danh mục</th><th>Giá bán</th><th>Giá vốn</th><th>Biên LN</th><th></th></tr></thead>
                <tbody>
                  {filteredCosts.map(p => {
                    const vs = p.variants || [];
                    return [
                      renderCostRow({
                        key: `p${p.id}`, label: p.name, category: p.category, price: vs.length ? 0 : p.price,
                        cost: p.costPrice, off: !p.isActive,
                        tag: vs.length ? "Giá vốn chung" : null,
                        onSave: () => saveProductCost(p),
                      }),
                      ...vs.map(v => renderCostRow({
                        key: `v${v.id}`, label: v.name || "Biến thể", category: "", price: v.price,
                        cost: v.costPrice, off: !p.isActive, child: true,
                        onSave: () => saveVariantCost(p, v),
                      })),
                    ];
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default Reports;