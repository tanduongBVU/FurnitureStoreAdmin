import { useState, useEffect, useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import api from "../../services/Api";
import Modal from "../../components/Modal/Modal";
import { isAdmin } from "../../utils/permissions";
import "./Inventory.css";

const PAGE_SIZE = 15;
const formatPrice = (n) => Number(n || 0).toLocaleString("vi-VN") + " ₫";
const formatDT = (d) => new Date(d).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric" });

// Trang PHIẾU NHẬP HÀNG: tạo phiếu (cộng tồn kho) và xem lịch sử các phiếu đã nhập.
// Giá nhập chỉ Admin thấy và nhập; nhân viên chỉ khai số lượng.
const PurchaseReceipts = () => {
  const admin = isAdmin();
  const [params, setParams] = useSearchParams();
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [detail, setDetail] = useState(null);
  const [showForm, setShowForm] = useState(params.get("new") === "1");
  const presetProductId = params.get("productId");

  const load = useCallback(() => {
    setLoading(true);
    api.get("/Inventory/receipts", { params: { page, pageSize: PAGE_SIZE } })
      .then(res => setData(res.data))
      .catch(() => setError("Không tải được danh sách phiếu nhập."))
      .finally(() => setLoading(false));
  }, [page]);
  useEffect(() => { load(); }, [load]);

  const closeForm = () => { setShowForm(false); setParams({}, { replace: true }); };
  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;

  return (
    <div className="iv">
      <div className="iv-head">
        <div>
          <h1>Phiếu nhập hàng</h1>
          <p>Mỗi phiếu nhập sẽ cộng vào tồn kho và ghi vào lịch sử biến động.{admin && " Giá nhập được dùng để tính giá vốn bình quân."}</p>
        </div>
        <button className="iv-btn" onClick={() => setShowForm(true)}>＋ Tạo phiếu nhập</button>
      </div>

      <div className="iv-card">
        {error && <p className="iv-error">⚠️ {error}</p>}
        {loading && !data ? <p className="iv-empty">Đang tải...</p> : data && data.items.length === 0 ? <p className="iv-empty">Chưa có phiếu nhập nào.</p> : data && (
          <div className="iv-table-wrap">
            <table className="iv-table">
              <thead><tr><th>Mã phiếu</th><th>Ngày nhập</th><th>Nhà cung cấp</th><th className="num">Số lượng</th>{admin && <th className="num">Tổng tiền</th>}<th>Người nhập</th><th></th></tr></thead>
              <tbody>
                {data.items.map(r => (
                  <tr key={r.id}>
                    <td><strong>{r.code}</strong></td>
                    <td>{formatDT(r.createdAt)}</td>
                    <td>{r.supplierName || <span className="iv-note">—</span>}</td>
                    <td className="num">{r.totalQuantity}</td>
                    {admin && <td className="num">{formatPrice(r.totalCost)}</td>}
                    <td>{r.createdBy}</td>
                    <td><div className="iv-actions"><button className="iv-btn iv-btn--ghost iv-btn--sm" onClick={() => setDetail(r)}>Xem</button></div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data && data.total > PAGE_SIZE && (
          <div className="iv-pager">
            <button className="iv-btn iv-btn--ghost iv-btn--sm" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>← Trước</button>
            Trang {page} / {totalPages}
            <button className="iv-btn iv-btn--ghost iv-btn--sm" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}>Sau →</button>
          </div>
        )}
      </div>

      {detail && (
        <Modal open size="md" title={`Phiếu nhập ${detail.code}`} onClose={() => setDetail(null)}
          footer={<button type="button" className="lx-modal-btn lx-modal-btn--ghost" onClick={() => setDetail(null)}>Đóng</button>}>
          <p className="iv-note">{formatDT(detail.createdAt)} · {detail.createdBy}{detail.supplierName && ` · NCC: ${detail.supplierName}`}</p>
          {detail.note && <p style={{ fontSize: 13 }}>Ghi chú: {detail.note}</p>}
          <table className="iv-table">
            <thead><tr><th>Sản phẩm</th><th className="num">SL</th>{admin && <th className="num">Giá nhập</th>}{admin && <th className="num">Thành tiền</th>}</tr></thead>
            <tbody>
              {detail.items.map((i, idx) => (
                <tr key={idx}>
                  <td>{i.productName}{i.variantName && <div className="iv-note">{i.variantName}</div>}</td>
                  <td className="num">{i.quantity}</td>
                  {admin && <td className="num">{i.unitCost ? formatPrice(i.unitCost) : "—"}</td>}
                  {admin && <td className="num">{i.unitCost ? formatPrice(i.unitCost * i.quantity) : "—"}</td>}
                </tr>
              ))}
            </tbody>
          </table>
          {admin && <p className="iv-total" style={{ marginTop: 10 }}>Tổng: {formatPrice(detail.totalCost)}</p>}
        </Modal>
      )}

      {showForm && (
        <ReceiptForm admin={admin} presetProductId={presetProductId} onClose={closeForm}
          onSaved={() => { closeForm(); setPage(1); load(); }} />
      )}
    </div>
  );
};

const emptyLine = (productId = "") => ({ productId, variantId: "", quantity: "", unitCost: "" });

const ReceiptForm = ({ admin, presetProductId, onClose, onSaved }) => {
  const [products, setProducts] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [supplierId, setSupplierId] = useState("");
  const [note, setNote] = useState("");
  const [lines, setLines] = useState([emptyLine(presetProductId || "")]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api.get("/Inventory/stock").then(res => setProducts(res.data.items)).catch(() => setError("Không tải được danh sách sản phẩm."));
    api.get("/Inventory/suppliers").then(res => setSuppliers(res.data.filter(s => s.isActive))).catch(() => {});
  }, []);

  const productOf = (id) => products.find(p => String(p.id) === String(id));
  const setLine = (i, patch) => setLines(prev => prev.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));
  const total = lines.reduce((s, l) => s + (Number(l.quantity) || 0) * (Number(l.unitCost) || 0), 0);

  const lineValid = (l) => {
    const p = productOf(l.productId);
    if (!p) return false;
    if (p.hasVariants && !l.variantId) return false;
    const q = Number(l.quantity);
    return Number.isInteger(q) && q >= 1;
  };
  const allValid = lines.length > 0 && lines.every(lineValid);

  const submit = async () => {
    setSaving(true);
    setError("");
    try {
      await api.post("/Inventory/receipts", {
        supplierId: supplierId ? Number(supplierId) : null,
        note,
        items: lines.map(l => ({
          productId: Number(l.productId),
          variantId: l.variantId ? Number(l.variantId) : null,
          quantity: Number(l.quantity),
          unitCost: admin ? Number(l.unitCost) || 0 : 0,
        })),
      });
      onSaved();
    } catch (e) {
      setError(e?.response?.data?.message || "Tạo phiếu nhập thất bại.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open size="md" title="Tạo phiếu nhập hàng" onClose={onClose}
      footer={
        <>
          <button type="button" className="lx-modal-btn lx-modal-btn--ghost" onClick={onClose}>Huỷ</button>
          <button type="button" className="lx-modal-btn lx-modal-btn--primary" disabled={!allValid || saving} onClick={submit}>{saving ? "Đang lưu..." : "Lưu phiếu nhập"}</button>
        </>
      }
    >
      <div className="iv-form">
        {error && <p className="iv-error">⚠️ {error}</p>}
        <div className="iv-field">
          <label>Nhà cung cấp</label>
          <select value={supplierId} onChange={e => setSupplierId(e.target.value)}>
            <option value="">— Không chọn —</option>
            {suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>

        <div className="iv-field">
          <label>Hàng nhập</label>
          <div className="iv-lines">
            {lines.map((l, i) => {
              const p = productOf(l.productId);
              return (
                <div key={i} className={`iv-line ${admin ? "" : "iv-line--nocost"}`}>
                  <select value={l.productId} onChange={e => setLine(i, { productId: e.target.value, variantId: "" })}>
                    <option value="">Chọn sản phẩm...</option>
                    {products.map(pr => <option key={pr.id} value={pr.id}>{pr.name}</option>)}
                  </select>
                  {p?.hasVariants ? (
                    <select value={l.variantId} onChange={e => setLine(i, { variantId: e.target.value })}>
                      <option value="">Chọn biến thể...</option>
                      {p.variants.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}
                    </select>
                  ) : <span className="iv-note">{p ? "Không có biến thể" : ""}</span>}
                  <input type="number" min="1" placeholder="SL" value={l.quantity} onChange={e => setLine(i, { quantity: e.target.value })} />
                  {admin && <input type="number" min="0" step="1000" placeholder="Giá nhập" value={l.unitCost} onChange={e => setLine(i, { unitCost: e.target.value })} />}
                  <button type="button" className="iv-x" disabled={lines.length === 1} onClick={() => setLines(prev => prev.filter((_, idx) => idx !== i))}>✕</button>
                </div>
              );
            })}
          </div>
          <div><button type="button" className="iv-btn iv-btn--ghost iv-btn--sm" style={{ marginTop: 8 }} onClick={() => setLines(prev => [...prev, emptyLine()])}>＋ Thêm dòng</button></div>
        </div>

        <div className="iv-field">
          <label>Ghi chú</label>
          <textarea rows={2} value={note} onChange={e => setNote(e.target.value)} placeholder="VD: nhập lô tháng 11, hoá đơn số..." />
        </div>
        {admin && <p className="iv-total">Tổng tiền nhập: {formatPrice(total)}</p>}
        {!admin && <p className="iv-note">Giá nhập do Admin cập nhật; phiếu của nhân viên chỉ ghi số lượng.</p>}
      </div>
    </Modal>
  );
};

export default PurchaseReceipts;