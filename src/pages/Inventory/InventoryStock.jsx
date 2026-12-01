import { Fragment, useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import api from "../../services/Api";
import Modal from "../../components/Modal/Modal";
import "./Inventory.css";

const REASONS = ["Kiểm kho (đếm thực tế)", "Hàng hỏng / lỗi", "Mất mát", "Nhập sai số liệu trước đó", "Khác"];
const LABEL = { ok: "Còn hàng", low: "Sắp hết", out: "Hết hàng" };

// Trang TỒN KHO: xem tồn từng sản phẩm / biến thể, cảnh báo sắp hết, điều chỉnh về số thực tế.
const InventoryStock = () => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [showHidden, setShowHidden] = useState(false);
  const [adj, setAdj] = useState(null); // { product, variant|null }

  const load = useCallback(() => {
    setLoading(true);
    setError("");
    api.get("/Inventory/stock", { params: { q: search || undefined, filter, includeHidden: showHidden } })
      .then(res => setData(res.data))
      .catch(() => setError("Không tải được tồn kho. Kiểm tra Backend đang chạy."))
      .finally(() => setLoading(false));
  }, [search, filter, showHidden]);

  useEffect(() => {
    const t = setTimeout(load, 250); // đợi gõ xong mới tải
    return () => clearTimeout(t);
  }, [load]);

  const counts = data?.counts;

  return (
    <div className="iv">
      <div className="iv-head">
        <div>
          <h1>Tồn kho</h1>
          <p>Số lượng hiện có của từng sản phẩm và biến thể. Mọi thay đổi tồn đều được ghi vào <Link className="iv-link" to="/stock-movements">Lịch sử biến động</Link>.</p>
        </div>
        <Link to="/purchases?new=1" className="iv-btn">＋ Nhập hàng</Link>
      </div>

      <div className="iv-card">
        <div className="iv-bar">
          <input className="iv-search" placeholder="Tìm sản phẩm..." value={search} onChange={e => setSearch(e.target.value)} />
          <div className="iv-chips">
            {[["all", `Tất cả${counts ? ` (${counts.all})` : ""}`], ["low", `Sắp hết${counts ? ` (${counts.low})` : ""}`], ["out", `Hết hàng${counts ? ` (${counts.out})` : ""}`]].map(([k, l]) => (
              <button key={k} className={`iv-chip ${filter === k ? "active" : ""}`} onClick={() => setFilter(k)}>{l}</button>
            ))}
          </div>
          <span className="iv-spacer" />
          <label className="iv-check"><input type="checkbox" checked={showHidden} onChange={e => setShowHidden(e.target.checked)} /> Hiện cả sản phẩm đã ẩn</label>
        </div>

        {error && <p className="iv-error">⚠️ {error}</p>}
        {loading && !data ? <p className="iv-empty">Đang tải...</p> : data && data.items.length === 0 ? <p className="iv-empty">Không có sản phẩm nào.</p> : data && (
          <div className="iv-table-wrap">
            <table className="iv-table">
              <thead><tr><th>Sản phẩm</th><th>Danh mục</th><th className="num">Tồn</th><th>Tình trạng</th><th></th></tr></thead>
              <tbody>
                {data.items.map(p => (
                  <Fragment key={p.id}>
                    <tr className={p.isActive ? "" : "iv-off"}>
                      <td>
                        <div className="iv-pcell">
                          <div className="iv-pimg">{p.image ? <img src={p.image} alt="" /> : "🪑"}</div>
                          <div>
                            <strong>{p.name}</strong>
                            {!p.isActive && <span className="iv-badge iv-badge--muted" style={{ marginLeft: 8 }}>Đã ẩn</span>}
                            {p.hasVariants && <div className="iv-note">{p.variants.length} biến thể · tồn tổng gồm cả các biến thể</div>}
                          </div>
                        </div>
                      </td>
                      <td>{p.category}</td>
                      <td className="num"><strong>{p.stock}</strong></td>
                      <td><span className={`iv-badge iv-badge--${p.status}`}>{LABEL[p.status]}</span></td>
                      <td>
                        <div className="iv-actions">
                          <Link className="iv-btn iv-btn--ghost iv-btn--sm" to={`/purchases?new=1&productId=${p.id}`}>＋ Nhập</Link>
                          {!p.hasVariants && <button className="iv-btn iv-btn--ghost iv-btn--sm" onClick={() => setAdj({ product: p, variant: null })}>Điều chỉnh</button>}
                          <Link className="iv-btn iv-btn--ghost iv-btn--sm" to={`/stock-movements?productId=${p.id}`}>Lịch sử</Link>
                        </div>
                      </td>
                    </tr>
                    {p.variants.map(v => (
                      <tr key={`v${v.id}`} className="iv-child">
                        <td style={{ paddingLeft: 58 }}>↳ {v.name || "Biến thể"}</td>
                        <td></td>
                        <td className="num">{v.stock}</td>
                        <td><span className={`iv-badge iv-badge--${v.status}`}>{LABEL[v.status]}</span></td>
                        <td><div className="iv-actions"><button className="iv-btn iv-btn--ghost iv-btn--sm" onClick={() => setAdj({ product: p, variant: v })}>Điều chỉnh</button></div></td>
                      </tr>
                    ))}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data && <p className="iv-note" style={{ marginTop: 12 }}>Sắp hết = tồn từ {data.lowLimit} trở xuống.</p>}
      </div>

      {adj && <AdjustModal target={adj} onClose={() => setAdj(null)} onDone={() => { setAdj(null); load(); }} />}
    </div>
  );
};

const AdjustModal = ({ target, onClose, onDone }) => {
  const { product, variant } = target;
  const current = variant ? variant.stock : product.stock;
  const [newStock, setNewStock] = useState(String(current));
  const [reason, setReason] = useState(REASONS[0]);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const n = Number(newStock);
  const delta = n - current;
  const valid = newStock !== "" && Number.isInteger(n) && n >= 0 && delta !== 0;

  const submit = async () => {
    setSaving(true);
    setError("");
    try {
      await api.post("/Inventory/adjust", { productId: product.id, variantId: variant?.id ?? null, newStock: n, reason, note });
      onDone();
    } catch (e) {
      setError(e?.response?.data?.message || "Điều chỉnh thất bại.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open size="sm"
      title="Điều chỉnh tồn kho"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="lx-modal-btn lx-modal-btn--ghost" onClick={onClose}>Huỷ</button>
          <button type="button" className="lx-modal-btn lx-modal-btn--primary" disabled={!valid || saving} onClick={submit}>{saving ? "Đang lưu..." : "Lưu điều chỉnh"}</button>
        </>
      }
    >
      <div className="iv-form">
        {error && <p className="iv-error">⚠️ {error}</p>}
        <div><strong>{product.name}</strong>{variant && <div className="iv-note">Biến thể: {variant.name}</div>}</div>
        <div className="iv-field">
          <label>Tồn hiện tại: {current} — nhập số tồn THỰC TẾ mới</label>
          <input type="number" min="0" value={newStock} onChange={e => setNewStock(e.target.value)} />
          {valid && <span className={delta > 0 ? "iv-pos" : "iv-neg"}>{delta > 0 ? "+" : ""}{delta}</span>}
        </div>
        <div className="iv-field">
          <label>Lý do *</label>
          <select value={reason} onChange={e => setReason(e.target.value)}>{REASONS.map(r => <option key={r}>{r}</option>)}</select>
        </div>
        <div className="iv-field">
          <label>Ghi chú (không bắt buộc)</label>
          <textarea rows={2} value={note} onChange={e => setNote(e.target.value)} />
        </div>
      </div>
    </Modal>
  );
};

export default InventoryStock;