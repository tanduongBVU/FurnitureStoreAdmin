import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import api from "../../services/Api";
import { isAdmin } from "../../utils/permissions";
import { TIER_CLASS } from "./Customers";
import "../Inventory/Inventory.css";
import "./Customers.css";

const money = (n) => Number(n || 0).toLocaleString("vi-VN") + " ₫";
const fmt = (d) => d ? new Date(d).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" }) : "—";
const ORDER_BADGE = { "Hoàn thành": "iv-badge--ok", "Huỷ": "iv-badge--out", "Đang giao": "iv-badge--blue", "Đang xử lý": "iv-badge--blue", "Chờ xác nhận": "iv-badge--low" };

const CustomerDetail = () => {
  const { id } = useParams();
  const admin = isAdmin();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [noteErr, setNoteErr] = useState("");

  const load = () =>
    api.get(`/Customers/${id}`).then(r => setData(r.data)).catch(e =>
      setError(e.response?.status === 404 ? "Không tìm thấy khách hàng." : "Không thể tải hồ sơ khách hàng."));
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [id]);

  const addNote = async () => {
    if (!note.trim()) { setNoteErr("Vui lòng nhập nội dung ghi chú."); return; }
    setSaving(true); setNoteErr("");
    try {
      await api.post(`/Customers/${id}/notes`, { content: note });
      setNote("");
      await load();
    } catch (e) {
      setNoteErr(e.response?.data?.message || "Không lưu được ghi chú.");
    } finally { setSaving(false); }
  };

  const delNote = async (nid) => {
    if (!window.confirm("Xoá ghi chú này?")) return;
    try { await api.delete(`/Customers/${id}/notes/${nid}`); await load(); }
    catch (e) { setNoteErr(e.response?.data?.message || "Không xoá được ghi chú."); }
  };

  if (error) return <div className="iv"><p className="iv-error">{error}</p><Link className="iv-link" to="/customers">← Về danh sách</Link></div>;
  if (!data) return <div className="iv"><p className="iv-empty">Đang tải...</p></div>;

  const { customer: c, stats, tier, nextTier, orders, notes } = data;

  return (
    <div className="iv">
      <div className="iv-head">
        <div>
          <Link className="iv-link" to="/customers">← Danh sách khách hàng</Link>
          <h1 style={{ marginTop: 8 }}>{c.name} <span className={`tier ${TIER_CLASS[tier]}`}>{tier}</span></h1>
          <p>Khách #{c.id} · tham gia {new Date(c.createdAt).toLocaleDateString("vi-VN")}
            {c.status === "Bị khoá" && " · TÀI KHOẢN ĐANG BỊ KHOÁ"}</p>
        </div>
      </div>

      <div className="cu-kpis">
        <div className="cu-kpi"><small>Tổng chi tiêu</small><strong>{money(stats.totalSpent)}</strong></div>
        <div className="cu-kpi"><small>Đơn hoàn thành</small><strong>{stats.completedOrders}<em> / {stats.orders}</em></strong></div>
        <div className="cu-kpi"><small>Giá trị TB / đơn</small><strong>{money(stats.avgOrder)}</strong></div>
        <div className="cu-kpi"><small>Mua gần nhất</small><strong>{stats.lastOrderAt ? new Date(stats.lastOrderAt).toLocaleDateString("vi-VN") : "—"}</strong></div>
      </div>

      <div className="cu-grid">
        <div className="iv-card">
          <h3 className="cu-h">Thông tin liên hệ</h3>
          <dl className="cu-dl">
            <dt>Email</dt><dd>{c.email}</dd>
            <dt>Điện thoại</dt><dd>{c.phone || "—"}</dd>
            <dt>Địa chỉ</dt><dd>{c.address || "—"}</dd>
            <dt>Đăng nhập bằng</dt><dd>{c.authProvider === "google" ? "Google" : "Email / mật khẩu"}</dd>
          </dl>
          <p className="iv-note">Thông tin do khách tự quản lý, nhân viên chỉ xem. {admin && <>Khoá/mở khoá tài khoản ở <Link className="iv-link" to="/users">Quản trị › Người dùng</Link>.</>}</p>

          <h3 className="cu-h" style={{ marginTop: 18 }}>Hạng thành viên</h3>
          {nextTier
            ? <p className="cu-next">Cần thêm <strong>{money(nextTier.missing)}</strong> để lên hạng <span className={`tier ${TIER_CLASS[nextTier.name]}`}>{nextTier.name}</span></p>
            : <p className="cu-next">Đã đạt hạng cao nhất 🎉</p>}
        </div>

        <div className="iv-card">
          <h3 className="cu-h">Ghi chú nội bộ</h3>
          <p className="iv-note">Chỉ nhân viên thấy, khách hàng không thấy.</p>
          <div className="iv-field" style={{ margin: "10px 0" }}>
            <textarea rows={3} maxLength={1000} placeholder="VD: Khách thích gỗ óc chó, cần giao buổi tối..."
              value={note} onChange={e => setNote(e.target.value)} />
            {noteErr && <p className="iv-error" style={{ margin: 0 }}>{noteErr}</p>}
            <div><button className="iv-btn" disabled={saving} onClick={addNote}>{saving ? "Đang lưu..." : "Thêm ghi chú"}</button></div>
          </div>
          {notes.length === 0 ? <p className="iv-empty">Chưa có ghi chú nào.</p> : (
            <ul className="cu-notes">
              {notes.map(n => (
                <li key={n.id}>
                  <p>{n.content}</p>
                  <small>{n.createdBy} · {fmt(n.createdAt)}
                    {admin && <button className="cu-del" onClick={() => delNote(n.id)}>Xoá</button>}
                  </small>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="iv-card">
        <h3 className="cu-h">Lịch sử đơn hàng ({orders.length})</h3>
        {orders.length === 0 ? <p className="iv-empty">Khách chưa có đơn hàng nào.</p> : (
          <div className="iv-table-wrap">
            <table className="iv-table">
              <thead><tr><th>Mã đơn</th><th>Ngày đặt</th><th className="num">SL</th><th className="num">Tổng tiền</th><th>Thanh toán</th><th>Trạng thái</th></tr></thead>
              <tbody>
                {orders.map(o => (
                  <tr key={o.id}>
                    <td><Link className="iv-link" to={`/orders/${o.id}`}>#{o.id}</Link></td>
                    <td>{fmt(o.createdAt)}</td>
                    <td className="num">{o.items}</td>
                    <td className="num">{money(o.total)}</td>
                    <td>{o.paymentMethod} · {o.paymentStatus}</td>
                    <td><span className={`iv-badge ${ORDER_BADGE[o.status] || "iv-badge--muted"}`}>{o.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default CustomerDetail;