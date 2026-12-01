import { useState, useEffect } from "react";
import { NavLink, useLocation } from "react-router-dom";
import useAdminUser from "../../hooks/useAdminUser";
import "./Sidebar.css";

// Menu chia theo BỘ PHẬN. Mỗi nhóm có menu con; nhóm không có menu con nào hiển thị được
// (do phân quyền adminOnly, hoặc chưa làm) sẽ tự ẩn.
// Khi làm thêm trang mới (Báo cáo, Kho, Khách hàng, Nhật ký...) chỉ cần thêm 1 dòng vào
// đúng nhóm — các dòng đang để comment bên dưới là chỗ dành sẵn.
const navGroups = [
  {
    key: "overview", icon: "📊", label: "Tổng quan",
    items: [
      { path: "/dashboard", icon: "📊", label: "Dashboard" },
    ],
    flat: true, // chỉ 1 mục → hiện thẳng, không cần menu cha xổ ra
  },
  {
    key: "sales", icon: "🛒", label: "Bán hàng",
    items: [
      { path: "/orders",   icon: "📦", label: "Đơn hàng" },
      { path: "/products", icon: "🪑", label: "Sản phẩm" },
      { path: "/bundles",  icon: "🎁", label: "Combo" },
    ],
  },
  {
    key: "accounting", icon: "💰", label: "Kế toán",
    items: [
      { path: "/reports", icon: "📈", label: "Báo cáo doanh thu", adminOnly: true },
    ],
  },
  {
    key: "warehouse", icon: "🏭", label: "Kho",
    items: [
      { path: "/inventory",       icon: "📋", label: "Tồn kho" },
      { path: "/purchases",       icon: "📥", label: "Phiếu nhập hàng" },
      { path: "/stock-movements", icon: "🔁", label: "Lịch sử biến động" },
      { path: "/suppliers",       icon: "🚚", label: "Nhà cung cấp" },
    ],
  },
  {
    key: "marketing", icon: "📣", label: "Marketing",
    items: [
      { path: "/coupons",   icon: "🎟️", label: "Mã giảm giá" },
      { path: "/blogposts", icon: "📝", label: "Cẩm nang" },
      // Giao diện Client: Backend chỉ cho Admin lưu (SettingsController) → ẩn khỏi nhân viên.
      { path: "/settings",  icon: "🎨", label: "Giao diện", adminOnly: true },
    ],
  },
  {
    key: "crm", icon: "🤝", label: "Chăm sóc khách hàng",
    items: [
      { path: "/customers", icon: "🧑‍💼", label: "Hồ sơ khách hàng" },
      { path: "/reviews",  icon: "⭐", label: "Đánh giá" },
      { path: "/contacts", icon: "✉️", label: "Liên hệ" },
      { path: "/services", icon: "🛠️", label: "Dịch vụ" },
    ],
  },
  {
    key: "system", icon: "⚙️", label: "Quản trị hệ thống",
    items: [
      { path: "/users", icon: "👥", label: "Người dùng", adminOnly: true },
      // { path: "/audit-logs", icon: "🕵️", label: "Nhật ký thao tác", adminOnly: true },
    ],
  },
];

const OPEN_KEY = "luxwood_admin_sidebar_open";
const loadOpen = () => {
  try { return JSON.parse(localStorage.getItem(OPEN_KEY)) || {}; } catch { return {}; }
};

// Thanh bên CHỈ còn logo + menu quản lý. Tên, ảnh đại diện, "Thông tin cá nhân" và "Đăng xuất"
// nằm ở menu avatar góc trên bên phải (components/Header).
const Sidebar = () => {
  const currentUser = useAdminUser();
  const role = currentUser?.role || "";
  const { pathname } = useLocation();
  const [open, setOpen] = useState(loadOpen);

  // Lọc theo quyền, bỏ nhóm rỗng
  const groups = navGroups
    .map(g => ({ ...g, items: g.items.filter(i => !i.adminOnly || role === "Admin") }))
    .filter(g => g.items.length > 0);

  // Nhóm đang chứa trang hiện tại luôn tự mở (vào thẳng /orders thì nhóm Bán hàng xổ ra)
  const hasActive = (g) => g.items.some(i => pathname === i.path || pathname.startsWith(i.path + "/"));
  useEffect(() => {
    const g = groups.find(hasActive);
    if (g && !open[g.key]) setOpen(prev => ({ ...prev, [g.key]: true }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, role]);

  useEffect(() => {
    try { localStorage.setItem(OPEN_KEY, JSON.stringify(open)); } catch { /* bỏ qua */ }
  }, [open]);

  const toggle = (key) => setOpen(prev => ({ ...prev, [key]: !prev[key] }));

  const linkClass = ({ isActive }) => `sidebar__link ${isActive ? "sidebar__link--active" : ""}`;

  return (
    <aside className="sidebar">
      {/* Logo */}
      <div className="sidebar__logo">
        <span className="sidebar__logo-icon">⬡</span>
        <div>
          <span className="sidebar__logo-text">LuxWood</span>
          <span className="sidebar__logo-sub">Admin Panel</span>
        </div>
      </div>

      {/* Nav */}
      <nav className="sidebar__nav">
        {groups.map(g => {
          if (g.flat) {
            const { path, icon, label } = g.items[0];
            return (
              <NavLink key={g.key} to={path} className={linkClass}>
                <span className="sidebar__icon">{icon}</span>
                <span>{label}</span>
              </NavLink>
            );
          }
          const isOpen = !!open[g.key];
          const active = hasActive(g);
          return (
            <div className="sidebar__group" key={g.key}>
              <button
                type="button"
                className={`sidebar__parent ${active ? "sidebar__parent--active" : ""}`}
                onClick={() => toggle(g.key)}
                aria-expanded={isOpen}
              >
                <span className="sidebar__icon">{g.icon}</span>
                <span className="sidebar__parent-label">{g.label}</span>
                <span className={`sidebar__chevron ${isOpen ? "sidebar__chevron--open" : ""}`}>›</span>
              </button>
              {isOpen && (
                <div className="sidebar__children">
                  {g.items.map(({ path, icon, label, end }) => (
                    <NavLink key={path} to={path} end={end} className={(s) => `${linkClass(s)} sidebar__link--child`}>
                      <span className="sidebar__icon">{icon}</span>
                      <span>{label}</span>
                    </NavLink>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </nav>
    </aside>
  );
};

export default Sidebar;