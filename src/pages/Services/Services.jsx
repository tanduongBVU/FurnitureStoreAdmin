import { useState, useEffect } from "react";
import ReactQuill from "react-quill-new";
import "react-quill-new/dist/quill.snow.css";
import api from "../../services/Api";
import ConfirmDialog from "../../components/Modal/ConfirmDialog";
import ImageUploadInput from "../../components/ImageUploadInput/ImageUploadInput";
import FieldError from "../../components/FieldError/FieldError";
import useFormValidation from "../../hooks/useFormValidation";
import { required, minLength, maxLength, integer, minValue, imagePath } from "../../utils/validators";
import "./Services.css";

// Toolbar có "video" — Quill sẽ hỏi dán link video (VD: link nhúng YouTube) rồi tự chèn
// khung xem trước vào bài, y hệt cách chèn ảnh.
const QUILL_MODULES = {
  toolbar: [
    [{ header: [2, 3, false] }],
    ["bold", "italic", "underline"],
    [{ list: "ordered" }, { list: "bullet" }],
    ["blockquote", "link", "image", "video"],
    ["clean"],
  ],
};

const TYPE_LABELS = {
  "thi-cong": "Dịch vụ thi công",
  "thiet-ke": "Dịch vụ thiết kế",
};

const emptyForm = {
  type: "thi-cong",
  title: "",
  image: "",
  shortDescription: "",
  content: "",
  displayOrder: 0,
};

// Luật kiểm tra từng ô — lỗi hiện chữ đỏ ngay dưới ô nhập
const RULES = {
  title: [
    required("Vui lòng nhập tên dịch vụ."),
    minLength(3, "Tên dịch vụ cần ít nhất 3 ký tự."),
    maxLength(200, "Tên dịch vụ tối đa 200 ký tự."),
  ],
  image: [imagePath()],
  shortDescription: [maxLength(300, "Mô tả ngắn tối đa 300 ký tự.")],
  displayOrder: [
    integer("Thứ tự hiển thị phải là số nguyên."),
    minValue(0, "Thứ tự hiển thị không được âm."),
  ],
};

const Services = () => {
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filterType, setFilterType] = useState("all");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  // Hộp xác nhận Ẩn / Hiện lại dịch vụ (giống trang Sản phẩm và Combo)
  const [confirm, setConfirm] = useState({ service: null, busy: false, error: "" });
  const { errors, validateField, validateAll, clearError, setErrors } = useFormValidation(RULES);

  const fetchData = () => {
    setLoading(true);
    api
      .get("/Services/all")
      .then((res) => setServices(res.data))
      .catch(() => setError("Không thể tải danh sách dịch vụ."))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Gõ lại thì xoá lỗi của chính ô đó
  const setField = (f, v) => {
    setForm((p) => ({ ...p, [f]: v }));
    clearError(f);
  };

  const openCreate = () => {
    setForm({ ...emptyForm, type: filterType !== "all" ? filterType : "thi-cong" });
    setEditingId(null);
    setFormError("");
    setErrors({});
    setShowForm(true);
  };

  const openEdit = (s) => {
    setForm({
      type: s.type,
      title: s.title,
      image: s.image || "",
      shortDescription: s.shortDescription || "",
      content: s.content || "",
      displayOrder: s.displayOrder ?? 0,
    });
    setEditingId(s.id);
    setFormError("");
    setErrors({});
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setFormError("");
    setErrors({});
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError("");
    if (!validateAll(form)) return;

    setSaving(true);

    const payload = {
      type: form.type,
      title: form.title.trim(),
      image: form.image.trim(),
      shortDescription: form.shortDescription.trim(),
      content: form.content,
      displayOrder: Number(form.displayOrder) || 0,
    };

    try {
      if (editingId) {
        await api.put(`/Services/${editingId}`, { id: editingId, ...payload, isActive: true });
      } else {
        await api.post("/Services", payload);
      }
      closeForm();
      fetchData();
    } catch (err) {
      setFormError(err.response?.data?.message || "Có lỗi xảy ra, vui lòng thử lại.");
    } finally {
      setSaving(false);
    }
  };

  const askToggleActive = (service) => setConfirm({ service, busy: false, error: "" });

  const doToggleActive = async () => {
    const service = confirm.service;
    if (!service) return;
    setConfirm((c) => ({ ...c, busy: true, error: "" }));
    try {
      if (service.isActive) {
        await api.delete(`/Services/${service.id}`);
      } else {
        await api.patch(`/Services/${service.id}/restore`);
      }
      setConfirm({ service: null, busy: false, error: "" });
      fetchData();
    } catch {
      setConfirm((c) => ({ ...c, busy: false, error: "Lỗi khi cập nhật trạng thái hiển thị dịch vụ!" }));
    }
  };

  const filtered = filterType === "all" ? services : services.filter((s) => s.type === filterType);

  return (
    <div className="services-admin-page">
      <div className="services-admin-header">
        <div>
          <h1>Dịch vụ</h1>
          <p>Quản lý nội dung Dịch vụ thi công & Dịch vụ thiết kế hiển thị ở Client.</p>
        </div>
        <button className="services-admin-create-btn" onClick={openCreate}>
          + Thêm dịch vụ
        </button>
      </div>

      <div className="services-admin-filter">
        {["all", "thi-cong", "thiet-ke"].map((t) => (
          <button
            key={t}
            className={`services-filter-btn ${filterType === t ? "services-filter-btn--active" : ""}`}
            onClick={() => setFilterType(t)}
          >
            {t === "all" ? "Tất cả" : TYPE_LABELS[t]}
          </button>
        ))}
      </div>

      {error && <div className="services-admin-error">⚠️ {error}</div>}

      {loading ? (
        <p className="services-admin-loading">Đang tải...</p>
      ) : filtered.length === 0 ? (
        <div className="services-admin-empty">
          <span style={{ fontSize: 40 }}>🛠️</span>
          <p>Chưa có dịch vụ nào trong mục này.</p>
        </div>
      ) : (
        <div className="services-admin-grid">
          {filtered.map((s) => (
            <div className={`services-admin-card ${!s.isActive ? "services-admin-card--hidden" : ""}`} key={s.id}>
              <div className="services-admin-card__img">
                {s.image ? <img src={s.image} alt={s.title} /> : <span>🛠️</span>}
              </div>
              <div className="services-admin-card__body">
                <span className="services-admin-card__type">{TYPE_LABELS[s.type] || s.type}</span>
                <h3>{s.title}</h3>
                <p>{s.shortDescription}</p>
                <div className="services-admin-card__actions">
                  <button onClick={() => openEdit(s)}>✏️ Sửa</button>
                  <button onClick={() => askToggleActive(s)}>
                    {s.isActive ? "🙈 Ẩn" : "👁️ Hiện lại"}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {showForm && (
        <div className="services-admin-modal-overlay" onClick={closeForm}>
          <div className="services-admin-modal" onClick={(e) => e.stopPropagation()}>
            <h2>{editingId ? "Sửa dịch vụ" : "Thêm dịch vụ mới"}</h2>
            <form onSubmit={handleSubmit} noValidate>
              {formError && <p className="services-admin-modal-error">⚠️ {formError}</p>}

              <div className="services-admin-field">
                <label>Loại dịch vụ *</label>
                <select value={form.type} onChange={(e) => setField("type", e.target.value)}>
                  <option value="thi-cong">Dịch vụ thi công</option>
                  <option value="thiet-ke">Dịch vụ thiết kế</option>
                </select>
              </div>

              <div className="services-admin-field">
                <label>Tên dịch vụ *</label>
                <input
                  type="text"
                  name="title"
                  className={errors.title ? "is-invalid" : ""}
                  value={form.title}
                  onChange={(e) => setField("title", e.target.value)}
                  onBlur={() => validateField("title", form)}
                />
                <FieldError message={errors.title} />
              </div>

              <div className="services-admin-field">
                <label>URL ảnh</label>
                <ImageUploadInput
                  value={form.image}
                  onChange={(url) => setField("image", url)}
                  placeholder="https://... hoặc tải lên từ máy →"
                />
                <FieldError message={errors.image} />
              </div>

              <div className="services-admin-field">
                <label>Mô tả ngắn</label>
                <textarea
                  rows={2}
                  name="shortDescription"
                  className={errors.shortDescription ? "is-invalid" : ""}
                  value={form.shortDescription}
                  onChange={(e) => setField("shortDescription", e.target.value)}
                  onBlur={() => validateField("shortDescription", form)}
                />
                <FieldError message={errors.shortDescription} />
              </div>

              <div className="services-admin-field">
                <label>Nội dung chi tiết</label>
                <ReactQuill
                  theme="snow"
                  value={form.content}
                  onChange={(v) => setField("content", v)}
                  modules={QUILL_MODULES}
                  placeholder="Viết nội dung chi tiết dịch vụ tại đây — có thể chèn ảnh và video ngay trong bài..."
                />
              </div>

              <div className="services-admin-field">
                <label>Thứ tự hiển thị</label>
                <input
                  type="number"
                  name="displayOrder"
                  className={errors.displayOrder ? "is-invalid" : ""}
                  value={form.displayOrder}
                  onChange={(e) => setField("displayOrder", e.target.value)}
                  onBlur={() => validateField("displayOrder", form)}
                />
                <FieldError message={errors.displayOrder} />
              </div>

              <div className="services-admin-modal-actions">
                <button type="button" className="services-admin-cancel" onClick={closeForm}>Huỷ</button>
                <button type="submit" className="services-admin-save" disabled={saving}>
                  {saving ? "Đang lưu..." : editingId ? "Lưu thay đổi" : "Thêm dịch vụ"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Xác nhận Ẩn / Hiện lại dịch vụ */}
      <ConfirmDialog
        open={!!confirm.service}
        title={confirm.service?.isActive ? "Ẩn dịch vụ" : "Hiện lại dịch vụ"}
        message={`Bạn có chắc muốn ${confirm.service?.isActive ? "ẩn" : "hiện lại"} dịch vụ "${confirm.service?.title ?? ""}" không?`}
        note={confirm.service?.isActive
          ? "Dịch vụ sẽ không còn hiện cho khách, có thể hiện lại bất cứ lúc nào."
          : "Dịch vụ sẽ hiện lại cho khách."}
        confirmLabel={confirm.service?.isActive ? "Ẩn dịch vụ" : "Hiện lại"}
        danger={!!confirm.service?.isActive}
        busy={confirm.busy}
        error={confirm.error}
        onConfirm={doToggleActive}
        onCancel={() => setConfirm({ service: null, busy: false, error: "" })}
      />
    </div>
  );
};

export default Services;