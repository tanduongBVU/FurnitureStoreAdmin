import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import api from "../../services/Api";
import "../Inventory/Inventory.css";
import "./Customers.css";

const money = (n) => Number(n || 0).toLocaleString("vi-VN") + " ₫";
export const TIER_CLASS = { "Thành viên": "tier--base", "Bạc": "tier--silver", "Vàng": "tier--gold", "Kim cương": "tier--diamond" };
const PAGE_SIZE = 10;

const Customers = () => {
  const [data, setData] = useState({ tierRules: [], customers: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [tier, setTier] = useState("Tất cả");
  const [page, setPage] = useState(1);

  useEffect(() => {
    api.get("/Customers")
      .then(r => setData(r.data))
      .catch(() => setError("Không thể tải danh sách khách hàng."))
      .finally(() => setLoading(false));
  }, []);

  const tiers = ["Tất cả", ...data.tierRules.map(t => t.name)];
  const countBy = useMemo(() => {
    const m = {};
    data.customers.forEach(c => { m[c.tier] = (m[c.tier] || 0) + 1; });
    return m;
  }, [data]);

  const filtered = data.customers.filter(c => {
    const q = search.trim().toLowerCase();
    const okSearch = !q || c.name?.toLowerCase().includes(q) || c.email?.toLowerCase().includes(q) || (c.phone || "").includes(q);
    return okSearch && (tier === "Tất cả" || c.tier === tier);
  });
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const rows = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <div className="iv">
      <div className="iv-head">
        <div>
          <h1>Hồ sơ khách hàng</h1>
          <p>Hạng thành viên tự tính theo tổng chi tiêu của các đơn đã hoàn thành.</p>
        </div>
      </div>

      <div className="cu-rules">
        {data.tierRules.map(t => (
          <div key={t.name} className="cu-rule">
            <span className={`tier ${TIER_CLASS[t.name]}`}>{t.name}</span>
            <small>{t.minSpent > 0 ? `từ ${money(t.minSpent)}` : "mặc định"}</small>
            <strong>{countBy[t.name] || 0} khách</strong>
          </div>
        ))}
      </div>

      <div className="iv-card">
        <div className="iv-bar">
          <input className="iv-search" placeholder="Tìm tên, email, số điện thoại..." value={search}
            onChange={e => { setSearch(e.target.value); setPage(1); }} />
          <div className="iv-chips">
            {tiers.map(t => (
              <button key={t} className={`iv-chip ${tier === t ? "active" : ""}`}
                onClick={() => { setTier(t); setPage(1); }}>{t}</button>
            ))}
          </div>
        </div>

        {error && <p className="iv-error">{error}</p>}
        {loading ? <p className="iv-empty">Đang tải...</p> : (
          <div className="iv-table-wrap">
            <table className="iv-table">
              <thead>
                <tr>
                  <th>Khách hàng</th><th>Liên hệ</th><th>Hạng</th>
                  <th className="num">Số đơn</th><th className="num">Tổng chi tiêu</th><th>Mua gần nhất</th><th></th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr><td colSpan={7} className="iv-empty">Không có khách hàng nào</td></tr>
                ) : rows.map(c => (
                  <tr key={c.id} className={c.status === "Bị khoá" ? "iv-off" : ""}>
                    <td>
                      <Link className="iv-link" to={`/customers/${c.id}`}>{c.name}</Link>
                      {c.status === "Bị khoá" && <span className="iv-badge iv-badge--out" style={{ marginLeft: 8 }}>Bị khoá</span>}
                      <div className="iv-note">ID #{c.id} · tham gia {new Date(c.createdAt).toLocaleDateString("vi-VN")}</div>
                    </td>
                    <td>{c.email}<div className="iv-note">{c.phone || "—"}</div></td>
                    <td><span className={`tier ${TIER_CLASS[c.tier]}`}>{c.tier}</span></td>
                    <td className="num">{c.completedOrders}/{c.orders}</td>
                    <td className="num"><strong>{money(c.totalSpent)}</strong></td>
                    <td>{c.lastOrderAt ? new Date(c.lastOrderAt).toLocaleDateString("vi-VN") : "—"}</td>
                    <td><Link className="iv-btn iv-btn--ghost iv-btn--sm" to={`/customers/${c.id}`}>Xem hồ sơ</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {totalPages > 1 && (
          <div className="iv-pager">
            <button className="iv-btn iv-btn--ghost iv-btn--sm" disabled={page === 1} onClick={() => setPage(p => p - 1)}>← Trước</button>
            <span>Trang {page}/{totalPages}</span>
            <button className="iv-btn iv-btn--ghost iv-btn--sm" disabled={page === totalPages} onClick={() => setPage(p => p + 1)}>Sau →</button>
          </div>
        )}
        <p className="iv-note" style={{ marginTop: 10 }}>"Số đơn" = đơn hoàn thành / tổng đơn. Khách vãng lai (không đăng nhập) không có hồ sơ.</p>
      </div>
    </div>
  );
};

export default Customers;