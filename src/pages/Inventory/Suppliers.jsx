import { useState, useEffect, useCallback } from "react";
import api from "../../services/Api";
import Modal from "../../components/Modal/Modal";
import "./Inventory.css";

const EMPTY = { name: "", phone: "", email: "", address: "", note: "", isActive: true };

// Trang NHÀ CUNG CẤP: danh sách + thêm / sửa / ngừng hợp tác.
const Suppliers = () => {
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [edit, setEdit] = useState(null); // null | { id?, ...fields }

  const load = useCallback(() => {
    setLoading(true);
    api.get("/Inventory/suppliers")
      .then(res => setList(res.data))
      .catch(() => setError("Không tải được danh sách nhà cung cấp."))
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => { load(); }, [load]);

  return (
    <div className="iv">
      <div className="iv-head">
        <div>
          <h1>Nhà cung cấp</h1>
          <p>Nơi bạn nhập hàng. Chọn nhà cung cấp khi tạo phiếu nhập hàng.</p>
        </div>
        <button className="iv-btn" onClick={() => setEdit({ ...EMPTY })}>＋ Thêm nhà cung cấp</button>
      </div>

      <div className="iv-card">
        {error && <p className="iv-error">⚠️ {error}</p>}
        {loading ? <p className="iv-empty">Đang tải...</p> : list.length === 0 ? <p className="iv-empty">Chưa có nhà cung cấp nào.</p> : (
          <div className="iv-table-wrap">
            <table className="iv-table">
              <thead><tr><th>Tên</th><th>Điện thoại</th><th>Email</th><th>Địa chỉ</th><th>Trạng thái</th><th></th></tr></thead>
              <tbody>
                {list.map(s => (
                  <tr key={s.id} className={s.isActive ? "" : "iv-off"}>
                    <td><strong>{s.name}</strong>{s.note && <div className="iv-note">{s.note}</div>}</td>
                    <td>{s.phone || "—"}</td>
                    <td>{s.email || "—"}</td>
                    <td>{s.address || "—"}</td>
                    <td><span className={`iv-badge ${s.isActive ? "iv-badge--ok" : "iv-badge--muted"}`}>{s.isActive ? "Đang hợp tác" : "Ngừng hợp tác"}</span></td>
                    <td><div className="iv-actions"><button className="iv-btn iv-btn--ghost iv-btn--sm" onClick={() => setEdit({ ...s })}>Sửa</button></div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {edit && <SupplierForm initial={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load(); }} />}
    </div>
  );
};

const SupplierForm = ({ initial, onClose, onSaved }) => {
  const [f, setF] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const isEdit = !!initial.id;
  const set = (k, v) => setF(p => ({ ...p, [k]: v }));

  const submit = async () => {
    setSaving(true);
    setError("");
    try {
      const body = { name: f.name, phone: f.phone, email: f.email, address: f.address, note: f.note, isActive: f.isActive };
      if (isEdit) await api.put(`/Inventory/suppliers/${initial.id}`, body);
      else await api.post("/Inventory/suppliers", body);
      onSaved();
    } catch (e) {
      setError(e?.response?.data?.message || "Lưu thất bại.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open size="sm" title={isEdit ? "Sửa nhà cung cấp" : "Thêm nhà cung cấp"} onClose={onClose}
      footer={
        <>
          <button type="button" className="lx-modal-btn lx-modal-btn--ghost" onClick={onClose}>Huỷ</button>
          <button type="button" className="lx-modal-btn lx-modal-btn--primary" disabled={saving || f.name.trim().length < 2} onClick={submit}>{saving ? "Đang lưu..." : "Lưu"}</button>
        </>
      }
    >
      <div className="iv-form">
        {error && <p className="iv-error">⚠️ {error}</p>}
        <div className="iv-field"><label>Tên nhà cung cấp *</label><input value={f.name} onChange={e => set("name", e.target.value)} /></div>
        <div className="iv-field"><label>Điện thoại</label><input value={f.phone || ""} onChange={e => set("phone", e.target.value)} /></div>
        <div className="iv-field"><label>Email</label><input value={f.email || ""} onChange={e => set("email", e.target.value)} /></div>
        <div className="iv-field"><label>Địa chỉ</label><input value={f.address || ""} onChange={e => set("address", e.target.value)} /></div>
        <div className="iv-field"><label>Ghi chú</label><textarea rows={2} value={f.note || ""} onChange={e => set("note", e.target.value)} /></div>
        {isEdit && <label className="iv-check"><input type="checkbox" checked={f.isActive} onChange={e => set("isActive", e.target.checked)} /> Đang hợp tác</label>}
      </div>
    </Modal>
  );
};

export default Suppliers;