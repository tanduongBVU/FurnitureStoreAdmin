import { useState, useEffect } from "react";
import api from "../../services/Api";
import ImageUploadInput from "../../components/ImageUploadInput/ImageUploadInput";
import Modal from "../../components/Modal/Modal";
import "./BundleForm.css";

const formatPrice = (n) => Number(n).toLocaleString("vi-VN") + " ₫";
const fmtNum = (n) => Number(n).toLocaleString("vi-VN");

// Tên hiển thị của 1 biến thể (dựng từ Chất liệu + Màu, không phụ thuộc Backend có trả sẵn "name" hay không)
const variantLabel = (v) => [v.material, v.color].filter(Boolean).join(" · ");

let uidCounter = 0;
const nextUid = () => `row-${++uidCounter}`;

// Thêm / sửa combo (popup). SẢN PHẨM CÓ BIẾN THỂ phải chọn rõ 1 biến thể cho từng dòng — giá và tồn kho tính theo
// biến thể đó, không dùng giá chung của sản phẩm. Cùng 1 sản phẩm được thêm nhiều lần nếu khác biến thể.
const BundleFormModal = ({ bundleId = null, onClose, onSaved }) => {
  const isEdit = bundleId !== null;
  const [form, setForm] = useState(isEdit ? null : { name: "", description: "", image: "", discountPercent: 0 });
  const [allProducts, setAllProducts] = useState([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [productSearch, setProductSearch] = useState("");
  // [{ uid, productId, variantId (null = chưa chọn / sản phẩm không có biến thể), name, image, quantity, serverPrice }]
  const [selected, setSelected] = useState([]);
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [showRowErrors, setShowRowErrors] = useState(false);

  const set = (f, v) => setForm(p => ({ ...p, [f]: v }));

  const showError = (msg) => {
    setError(msg);
    document.querySelector(".lx-modal-body")?.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Toàn bộ sản phẩm đang bán, KÈM biến thể (endpoint Admin /Products/all trả sẵn "variants")
  useEffect(() => {
    api.get("/Products/all")
      .then(res => setAllProducts(res.data.filter(p => p.isActive)))
      .catch(() => setAllProducts([]))
      .finally(() => setLoadingProducts(false));
  }, []);

  // Chế độ SỬA: tải combo hiện có
  useEffect(() => {
    if (!isEdit) return;
    api.get(`/Bundles/${bundleId}`)
      .then(res => {
        const b = res.data;
        setForm({
          name: b.name,
          description: b.description || "",
          image: b.image || "",
          discountPercent: b.discountPercent,
        });
        setSelected(
          b.items.map(i => ({
            uid: nextUid(),
            productId: i.productId,
            variantId: i.variantId ?? null,
            name: i.productName,
            image: i.productImage,
            quantity: i.quantity,
            serverPrice: i.productPrice,
          }))
        );
      })
      .catch(() => setError("Không tìm thấy combo!"))
      .finally(() => setLoading(false));
  }, [bundleId, isEdit]);

  const productById = Object.fromEntries(allProducts.map(p => [p.id, p]));
  const discountOf = (p) => (p ? Number(p.discountPercent) || 0 : 0);
  const salePrice = (price, p) => Math.round(Number(price) * (1 - discountOf(p) / 100));

  // Thông tin đầy đủ của từng dòng đã chọn (suy ra từ danh sách sản phẩm hiện tại)
  const rows = selected.map(item => {
    const p = productById[item.productId];
    const variants = p?.variants || [];
    const hasVariants = variants.length > 0;
    const variant = hasVariants ? variants.find(v => v.id === item.variantId) : null;
    let unitPrice = null; // giá bán 1 sản phẩm/biến thể (đã trừ giảm giá của sản phẩm); null = chưa xác định
    if (p) {
      if (!hasVariants) unitPrice = salePrice(p.price, p);
      else if (variant) unitPrice = salePrice(variant.price, p);
    } else if (item.serverPrice != null) {
      unitPrice = item.serverPrice; // sản phẩm đã ẩn/xoá: dùng giá server trả về
    }
    const needsVariant = hasVariants && !variant; // chưa chọn (hoặc biến thể cũ đã bị xoá)
    const stock = variant ? variant.stock : p && !hasVariants ? p.stock : null;
    return { item, p, variants, hasVariants, variant, unitPrice, needsVariant, stock };
  });

  // Gợi ý tìm kiếm: sản phẩm KHÔNG biến thể đã chọn thì ẩn; sản phẩm CÓ biến thể vẫn hiện để thêm biến thể khác
  const selectedPlainIds = new Set(
    rows.filter(r => !r.hasVariants).map(r => r.item.productId)
  );
  const searchResults = productSearch.trim().length < 1
    ? []
    : allProducts
        .filter(p => (p.variants || []).length > 0 || !selectedPlainIds.has(p.id))
        .filter(p => p.name.toLowerCase().includes(productSearch.toLowerCase()))
        .slice(0, 8);

  const priceTextOf = (p) => {
    const vs = p.variants || [];
    if (vs.length === 0) return formatPrice(salePrice(p.price, p));
    const prices = vs.map(v => salePrice(v.price, p));
    const min = Math.min(...prices), max = Math.max(...prices);
    return min === max ? formatPrice(min) : `${fmtNum(min)} – ${formatPrice(max)}`;
  };

  const addProduct = (p) => {
    setSelected(prev => [
      ...prev,
      { uid: nextUid(), productId: p.id, variantId: null, name: p.name, image: p.image, quantity: 1, serverPrice: null },
    ]);
    setProductSearch("");
  };

  const removeRow = (uid) => setSelected(prev => prev.filter(s => s.uid !== uid));
  const setQuantity = (uid, qty) => {
    const q = Math.max(1, Number(qty) || 1);
    setSelected(prev => prev.map(s => (s.uid === uid ? { ...s, quantity: q } : s)));
  };
  const setVariant = (uid, variantId) =>
    setSelected(prev => prev.map(s => (s.uid === uid ? { ...s, variantId: variantId ? Number(variantId) : null } : s)));

  // Xem trước giá — ĐÚNG công thức Backend: làm tròn từng đơn vị (giá bán → giảm thêm % combo) rồi nhân số lượng.
  const pct = Number(form?.discountPercent) || 0;
  const priced = rows.filter(r => r.unitPrice != null);
  const subtotal = priced.reduce((s, r) => s + r.unitPrice * r.item.quantity, 0);
  const finalPrice = priced.reduce((s, r) => s + Math.round(r.unitPrice * (1 - pct / 100)) * r.item.quantity, 0);
  const missingCount = rows.filter(r => r.needsVariant).length;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setShowRowErrors(true);
    if (!form.name.trim()) { showError("Vui lòng nhập tên combo."); return; }
    if (selected.length < 2) { showError("Combo cần chọn ít nhất 2 sản phẩm."); return; }
    if (missingCount > 0) {
      showError(`Có ${missingCount} sản phẩm có biến thể nhưng chưa chọn biến thể — vui lòng chọn rõ biến thể cho từng dòng bị đánh dấu đỏ.`);
      return;
    }
    const keys = rows.map(r => `${r.item.productId}-${r.item.variantId ?? 0}`);
    if (new Set(keys).size !== keys.length) {
      showError("Có 2 dòng trùng sản phẩm và biến thể — hãy gộp lại bằng cách tăng số lượng.");
      return;
    }

    const payload = {
      name: form.name,
      description: form.description,
      image: form.image,
      discountPercent: pct,
      items: selected.map(s => ({ productId: s.productId, variantId: s.variantId ?? null, quantity: s.quantity })),
    };

    setSaving(true);
    try {
      if (isEdit) await api.put(`/Bundles/${bundleId}`, payload);
      else await api.post("/Bundles", payload);
      onSaved();
    } catch (err) {
      showError(err.response?.data?.message || (isEdit
        ? "Lỗi khi cập nhật combo! Kiểm tra lại backend."
        : "Lỗi khi tạo combo! Kiểm tra lại backend."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      size="md"
      title={isEdit ? `Sửa combo #${bundleId}` : "Thêm combo mới"}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="lx-modal-btn lx-modal-btn--ghost" onClick={onClose}>Huỷ</button>
          <button
            type="submit"
            form="bundle-form"
            className="lx-modal-btn lx-modal-btn--primary"
            disabled={saving || loading || !form}
          >
            {saving ? "Đang lưu..." : isEdit ? "Lưu thay đổi" : "Thêm combo"}
          </button>
        </>
      }
    >
      {loading ? (
        <div className="loading-box"><div className="spinner" /><p>Đang tải...</p></div>
      ) : !form ? (
        <div className="form-error">⚠️ {error || "Không tìm thấy combo!"}</div>
      ) : (
        <>
          {error && <div className="form-error">⚠️ {error}</div>}
          <form id="bundle-form" onSubmit={handleSubmit} noValidate>
            <div className="form-section">
              <h3>Thông tin combo</h3>
              <div className="form-grid">
                <div className="form-group full">
                  <label htmlFor="name">Tên combo *</label>
                  <input
                    id="name"
                    value={form.name}
                    onChange={e => set("name", e.target.value)}
                    placeholder="VD: Combo Phòng Khách Tiết Kiệm"
                  />
                </div>
                <div className="form-group full">
                  <label htmlFor="description">Mô tả</label>
                  <textarea
                    id="description"
                    rows={3}
                    value={form.description}
                    onChange={e => set("description", e.target.value)}
                    placeholder="Mô tả ngắn về combo..."
                  />
                </div>
                <div className="form-group full">
                  <label>URL ảnh đại diện combo (không bắt buộc)</label>
                  <ImageUploadInput
                    value={form.image}
                    onChange={url => set("image", url)}
                    placeholder="Để trống sẽ tự dùng ảnh sản phẩm đầu tiên, hoặc tải lên từ máy →"
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="discountPercent">Giảm thêm khi mua cả combo (%)</label>
                  <input
                    id="discountPercent"
                    type="number"
                    min={0}
                    max={90}
                    value={form.discountPercent}
                    onChange={e => set("discountPercent", e.target.value)}
                  />
                </div>
              </div>
            </div>

            <div className="form-section">
              <h3>Sản phẩm trong combo (chọn ít nhất 2)</h3>
              <p className="settings-field-hint" style={{ marginBottom: 10 }}>
                Sản phẩm có biến thể (chất liệu/màu) thì phải chọn rõ biến thể cho từng dòng — giá và tồn kho tính theo biến thể đã chọn.
                Muốn đưa nhiều biến thể của cùng 1 sản phẩm vào combo, thêm sản phẩm đó nhiều lần.
              </p>

              <div className="product-picker">
                <input
                  type="text"
                  placeholder="Gõ tên sản phẩm để thêm vào combo..."
                  value={productSearch}
                  onChange={e => setProductSearch(e.target.value)}
                  disabled={loadingProducts}
                />
                {searchResults.length > 0 && (
                  <div className="product-picker__results">
                    {searchResults.map(p => (
                      <button type="button" key={p.id} className="product-picker__item" onClick={() => addProduct(p)}>
                        <div className="product-picker__item-img">
                          {p.image ? <img src={p.image} alt={p.name} /> : <span>🪑</span>}
                        </div>
                        <div>
                          <p className="product-picker__item-name">{p.name}</p>
                          <p className="product-picker__item-price">
                            {priceTextOf(p)}
                            {(p.variants || []).length > 0 && ` · ${p.variants.length} biến thể`}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {rows.length === 0 ? (
                <p className="empty-note">Chưa chọn sản phẩm nào — gõ tên sản phẩm ở ô trên để thêm.</p>
              ) : (
                <div className="selected-items">
                  {rows.map(({ item, p, variants, hasVariants, unitPrice, needsVariant, stock }) => {
                    const bad = needsVariant && showRowErrors;
                    const overStock = stock != null && item.quantity > stock;
                    return (
                      <div
                        className="selected-item"
                        key={item.uid}
                        style={needsVariant ? { borderColor: bad ? "#dc2626" : "#f59e0b" } : undefined}
                      >
                        <div className="selected-item__img">
                          {item.image ? <img src={item.image} alt={item.name} /> : <span>🪑</span>}
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <span className="selected-item__name" style={{ display: "block" }}>{p ? p.name : item.name}</span>
                          {hasVariants && (
                            <select
                              value={item.variantId ?? ""}
                              onChange={e => setVariant(item.uid, e.target.value)}
                              style={{
                                marginTop: 4, width: "100%", maxWidth: 360, padding: "5px 8px", fontSize: 12.5,
                                borderRadius: 6, border: `1px solid ${bad ? "#dc2626" : "#cbd5e1"}`,
                              }}
                            >
                              <option value="">— Chọn biến thể —</option>
                              {variants.map(v => (
                                <option key={v.id} value={v.id}>
                                  {variantLabel(v)} — {formatPrice(salePrice(v.price, p))} (còn {v.stock})
                                </option>
                              ))}
                            </select>
                          )}
                          {needsVariant && (
                            <span style={{ display: "block", fontSize: 12, marginTop: 3, color: bad ? "#dc2626" : "#b45309" }}>
                              Chưa chọn biến thể
                            </span>
                          )}
                          {overStock && (
                            <span style={{ display: "block", fontSize: 12, marginTop: 3, color: "#dc2626" }}>
                              Không đủ hàng (còn {stock}) — khách sẽ không đặt được combo này
                            </span>
                          )}
                        </div>
                        <span className="selected-item__price">
                          {unitPrice != null ? formatPrice(unitPrice) : "—"}
                        </span>
                        <div className="qty-control">
                          <button type="button" onClick={() => setQuantity(item.uid, item.quantity - 1)}>−</button>
                          <input
                            type="number"
                            value={item.quantity}
                            onChange={e => setQuantity(item.uid, e.target.value)}
                          />
                          <button type="button" onClick={() => setQuantity(item.uid, item.quantity + 1)}>+</button>
                        </div>
                        <button type="button" className="selected-item__remove" onClick={() => removeRow(item.uid)}>✕</button>
                      </div>
                    );
                  })}
                </div>
              )}

              {rows.length > 0 && (
                <div className="price-preview">
                  <div className="price-preview__row">
                    <span>Tổng giá gốc</span>
                    <span>{formatPrice(subtotal)}</span>
                  </div>
                  <div className="price-preview__row price-preview__row--final">
                    <span>Giá combo (sau giảm {pct}%)</span>
                    <strong>{formatPrice(finalPrice)}</strong>
                  </div>
                  {missingCount > 0 && (
                    <p style={{ margin: "8px 0 0", fontSize: 12.5, color: "#b45309" }}>
                      Giá chưa tính đủ: còn {missingCount} dòng chưa chọn biến thể.
                    </p>
                  )}
                </div>
              )}
            </div>
          </form>
        </>
      )}
    </Modal>
  );
};

export default BundleFormModal;