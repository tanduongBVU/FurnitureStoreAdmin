import { useState, useEffect, useCallback } from "react";
import { Link, useSearchParams } from "react-router-dom";
import api from "../../services/Api";
import "./Inventory.css";

const PAGE_SIZE = 20;
const TYPES = ["Tồn đầu", "Nhập hàng", "Điều chỉnh", "Bán hàng", "Hoàn kho", "Mở lại đơn"];
const TYPE_CLASS = { "Tồn đầu": "iv-badge--muted", "Nhập hàng": "iv-badge--ok", "Điều chỉnh": "iv-badge--blue", "Bán hàng": "iv-badge--low", "Hoàn kho": "iv-badge--ok", "Mở lại đơn": "iv-badge--low" };
const formatDT = (d) => new Date(d).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric" });

// Trang LỊCH SỬ BIẾN ĐỘNG KHO: ai làm tồn đổi, đổi bao nhiêu, khi nào, vì sao.
const StockMovements = () => {
  const [params, setParams] = useSearchParams();
  const productId = params.get("productId");
  const [q, setQ] = useState("");
  const [type, setType] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    setLoading(true);
    setError("");
    api.get("/Inventory/movements", {
      params: { q: q || undefined, type: type || undefined, productId: productId || undefined, from: from || undefined, to: to || undefined, page, pageSize: PAGE_SIZE },
    })
      .then(res => setData(res.data))
      .catch(() => setError("Không tải được lịch sử kho."))
      .finally(() => setLoading(false));
  }, [q, type, productId, from, to, page]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;
  const refCell = (m) => {
    if (m.refType === "Order" && m.refId) return <Link className="iv-link" to={`/orders/${m.refId}`}>Đơn #{m.refId}</Link>;
    if (m.refType === "Receipt" && m.refId) return <Link className="iv-link" to="/purchases">PN{String(m.refId).padStart(5, "0")}</Link>;
    return <span className="iv-note">—</span>;
  };

  return (
    <div className="iv">
      <div className="iv-head">
        <div>
          <h1>Lịch sử biến động kho</h1>
          <p>Mỗi lần tồn kho thay đổi (nhập hàng, điều chỉnh, bán hàng, huỷ đơn...) đều được ghi lại ở đây.</p>
        </div>
      </div>

      <div className="iv-card">
        <div className="iv-bar">
          <input className="iv-search" placeholder="Tìm theo tên sản phẩm..." value={q} onChange={e => { setQ(e.target.value); setPage(1); }} />
          <select className="iv-select" value={type} onChange={e => { setType(e.target.value); setPage(1); }}>
            <option value="">Mọi loại</option>
            {TYPES.map(t => <option key={t}>{t}</option>)}
          </select>
          <label className="iv-check">Từ <input className="iv-input" type="date" value={from} max={to || undefined} onChange={e => { setFrom(e.target.value); setPage(1); }} /></label>
          <label className="iv-check">Đến <input className="iv-input" type="date" value={to} min={from || undefined} onChange={e => { setTo(e.target.value); setPage(1); }} /></label>
          {productId && <button className="iv-chip active" onClick={() => { setParams({}, { replace: true }); setPage(1); }}>Đang lọc 1 sản phẩm ✕</button>}
        </div>

        {error && <p className="iv-error">⚠️ {error}</p>}
        {loading && !data ? <p className="iv-empty">Đang tải...</p> : data && data.items.length === 0 ? <p className="iv-empty">Không có biến động nào.</p> : data && (
          <div className="iv-table-wrap">
            <table className="iv-table">
              <thead><tr><th>Thời gian</th><th>Sản phẩm</th><th>Loại</th><th className="num">Thay đổi</th><th className="num">Tồn sau</th><th>Nguồn</th><th>Ghi chú</th><th>Người thực hiện</th></tr></thead>
              <tbody>
                {data.items.map(m => (
                  <tr key={m.id}>
                    <td style={{ whiteSpace: "nowrap" }}>{formatDT(m.createdAt)}</td>
                    <td>{m.productName}{m.variantName && <div className="iv-note">{m.variantName}</div>}</td>
                    <td><span className={`iv-badge ${TYPE_CLASS[m.type] || "iv-badge--muted"}`}>{m.type}</span></td>
                    <td className={`num ${m.quantity > 0 ? "iv-pos" : "iv-neg"}`}>{m.quantity > 0 ? "+" : ""}{m.quantity}</td>
                    <td className="num">{m.stockAfter}</td>
                    <td>{refCell(m)}</td>
                    <td>{m.note || <span className="iv-note">—</span>}</td>
                    <td>{m.createdBy}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data && data.total > PAGE_SIZE && (
          <div className="iv-pager">
            <button className="iv-btn iv-btn--ghost iv-btn--sm" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>← Trước</button>
            Trang {page} / {totalPages} ({data.total} dòng)
            <button className="iv-btn iv-btn--ghost iv-btn--sm" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}>Sau →</button>
          </div>
        )}
      </div>
    </div>
  );
};

export default StockMovements;