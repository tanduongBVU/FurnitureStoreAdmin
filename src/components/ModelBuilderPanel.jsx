import { useEffect, useRef, useState } from "react";
import defaultApi from "../services/Api"; // axios instance của Admin (dùng khi không truyền prop api)

/**
 * Dựng mô hình 3D cho sản phẩm từ ảnh chụp xoay quanh (24 ảnh, cách đều 15°).
 * Props:
 *  - productId : id sản phẩm (phải LƯU sản phẩm trước rồi mới dựng 3D)
 *  - modelUrl  : đường dẫn .glb hiện có (nếu có)
 *  - api       : axios instance của Admin (đã gắn token), baseURL = https://localhost:7025/api
 *  - fileBase  : gốc để hiển thị file, vd "https://localhost:7025"
 *  - onChanged(newUrl|null)
 */
const POLL_MS = 1000;

// Thu nhỏ ảnh ngay trên trình duyệt (cạnh dài tối đa 1000px, JPEG) -> tải lên nhanh, không vướng giới hạn dung lượng.
// Thuật toán 3D vốn cũng chỉ dùng ảnh ~800px nên không mất chất lượng.
async function shrink(file, maxSide = 1000) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  const blob = await new Promise((res) => c.toBlob(res, "image/jpeg", 0.92));
  return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
}

export default function ModelBuilderPanel({ productId, modelUrl, api: apiProp, fileBase = "https://localhost:7025", onChanged }) {
  const api = apiProp || defaultApi;
  const [files, setFiles] = useState([]);
  const [tilted, setTilted] = useState([]);   // vòng ảnh phụ chụp nghiêng xuống (không bắt buộc)
  const [tiltDeg, setTiltDeg] = useState(30);
  const [topFile, setTopFile] = useState(null); // 1 ảnh chụp từ trên xuống (không bắt buộc)
  const [heightCm, setHeightCm] = useState(80);
  const [quality, setQuality] = useState(128);
  const [reverse, setReverse] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [step, setStep] = useState("");
  const [error, setError] = useState("");
  const [warnings, setWarnings] = useState([]);
  const timer = useRef(null);

  useEffect(() => {
    import("@google/model-viewer").catch(() => {
      if (!document.querySelector("script[data-mv]")) {
        const s = document.createElement("script");
        s.type = "module"; s.dataset.mv = "1";
        s.src = "https://unpkg.com/@google/model-viewer@3.5.0/dist/model-viewer.min.js";
        document.head.appendChild(s);
      }
    });
    return () => clearTimeout(timer.current);
  }, []);

  const pick = (e) => {
    const list = Array.from(e.target.files || []).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    setFiles(list); setError("");
  };

  const poll = (jobId) => {
    timer.current = setTimeout(async () => {
      try {
        const { data } = await api.get(`/model/${productId}/jobs/${jobId}`);
        if (data.status === "done") {
          setBusy(false); setProgress(100); setStep("Hoàn tất");
          setWarnings(data.warnings || []);
          onChanged?.(data.modelUrl);
        } else if (data.status === "error") {
          setBusy(false); setError(data.error || "Dựng thất bại.");
        } else {
          setProgress(data.progress || 0); setStep(data.step || ""); poll(jobId);
        }
      } catch (e) {
        setBusy(false); setError(e.response?.data?.message || `Lỗi khi theo dõi tiến độ (${e.response ? "mã lỗi " + e.response.status : e.message}).`);
      }
    }, POLL_MS);
  };

  const build = async () => {
    if (!productId) return setError("Hãy lưu sản phẩm trước, rồi mới dựng 3D.");
    if (files.length < 8) return setError("Cần ít nhất 8 ảnh (khuyến nghị 24).");
    setBusy(true); setError(""); setWarnings([]); setProgress(0); setStep("Đang tải ảnh lên");
    try {
      const fd = new FormData();
      const small = [];
      for (let i = 0; i < files.length; i++) {
        setStep(`Đang chuẩn bị ảnh ${i + 1}/${files.length}`);
        small.push(await shrink(files[i]));
      }
      setStep("Đang tải ảnh lên");
      small.forEach((f) => fd.append("files", f));
      for (const f of tilted) fd.append("tilted", await shrink(f));
      if (tilted.length) fd.append("tiltDeg", String(tiltDeg));
      if (topFile) fd.append("top", await shrink(topFile));
      fd.append("heightM", String(heightCm / 100));
      fd.append("resolution", String(quality));
      fd.append("reverse", String(reverse));
      const { data } = await api.post(`/model/${productId}/build`, fd, {
        // ép gửi dạng multipart (nếu axios đang đặt mặc định JSON thì file sẽ không tới được server)
        headers: { "Content-Type": "multipart/form-data" },
        timeout: 0,
      });
      poll(data.jobId);
    } catch (e) {
      setBusy(false); setError(e.response?.data?.message || `Không gửi được ảnh (${e.response ? "mã lỗi " + e.response.status : e.message}).`);
    }
  };

  const remove = async () => {
    if (!window.confirm("Gỡ mô hình 3D của sản phẩm này?")) return;
    try { await api.delete(`/model/${productId}`); onChanged?.(null); }
    catch (e) { setError(e.response?.data?.message || "Không gỡ được."); }
  };

  const box = { border: "1px solid #e5e7eb", borderRadius: 10, padding: 16, background: "#fff" };
  const lbl = { fontSize: 13, color: "#475569", display: "block", marginBottom: 4 };
  const inp = { padding: "6px 8px", border: "1px solid #cbd5e1", borderRadius: 6, width: "100%" };

  return (
    <div style={box}>
      <h3 style={{ margin: "0 0 4px" }}>Mô hình 3D</h3>
      <p style={{ margin: "0 0 12px", fontSize: 13, color: "#64748b" }}>
        Đặt sản phẩm lên bàn xoay, nền trơn (vải xanh lá/xanh dương), chụp 24 ảnh cách đều 15°, đặt tên theo thứ tự (01, 02, …).
      </p>

      {modelUrl && (
        <div style={{ marginBottom: 12 }}>
          <model-viewer src={fileBase + modelUrl} camera-controls auto-rotate shadow-intensity="1"
            style={{ width: "100%", height: 320, background: "#f1f5f9", borderRadius: 8 }} />
          <button type="button" onClick={remove} style={{ marginTop: 8, color: "#b91c1c", background: "none", border: "none", cursor: "pointer" }}>
            Gỡ mô hình 3D
          </button>
        </div>
      )}

      <input type="file" accept="image/*" multiple onChange={pick} disabled={busy} />
      <div style={{ fontSize: 13, margin: "6px 0 12px", color: files.length >= 8 ? "#15803d" : "#64748b" }}>
        Đã chọn {files.length} ảnh {files.length > 0 && files.length < 24 && "(24 ảnh cho kết quả tốt nhất)"}
      </div>

      <details style={{ margin: "0 0 12px" }}>
        <summary style={{ cursor: "pointer", fontSize: 13, color: "#92400e" }}>Ảnh bổ sung để dựng đúng chỗ lõm (không bắt buộc)</summary>
        <div style={{ fontSize: 13, color: "#475569", margin: "8px 0" }}>
          <b>Vòng ảnh chụp nghiêng xuống</b> (khuyến nghị 8–12 ảnh, cách đều 360°, máy ảnh cao hơn vật, nhìn chếch xuống): giúp lộ khoảng trống bị che khi nhìn ngang (vd. giữa các thanh ngang dưới mặt ghế).
          <input type="file" accept="image/*" multiple disabled={busy} style={{ display: "block", margin: "6px 0" }}
            onChange={(e) => setTilted(Array.from(e.target.files || []).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })))} />
          {tilted.length > 0 && (
            <label>Góc nghiêng (độ so với phương ngang):{" "}
              <input type="number" min={5} max={80} value={tiltDeg} onChange={(e) => setTiltDeg(+e.target.value)} disabled={busy} style={{ width: 70 }} /></label>
          )}
          <div style={{ marginTop: 10 }}><b>1 ảnh chụp thẳng từ trên xuống</b> (mặt trước của vật — phía máy ảnh ở ảnh 01 — nằm ở cạnh DƯỚI khung): chỉ có ích với vật không bị che phía trên (khung bàn, vòng, giá…).</div>
          <input type="file" accept="image/*" disabled={busy} style={{ display: "block", margin: "6px 0" }}
            onChange={(e) => setTopFile(e.target.files?.[0] || null)} />
        </div>
      </details>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <label><span style={lbl}>Chiều cao thật (cm)</span>
          <input style={inp} type="number" min={5} max={500} value={heightCm} onChange={(e) => setHeightCm(+e.target.value)} disabled={busy} /></label>
        <label><span style={lbl}>Chất lượng</span>
          <select style={inp} value={quality} onChange={(e) => setQuality(+e.target.value)} disabled={busy}>
            <option value={96}>Nhanh</option><option value={128}>Cân bằng</option><option value={160}>Chi tiết</option><option value={192}>Rất chi tiết</option>
          </select></label>
      </div>
      <label style={{ display: "block", fontSize: 13, marginTop: 10 }}>
        <input type="checkbox" checked={reverse} onChange={(e) => setReverse(e.target.checked)} disabled={busy} /> Bàn xoay ngược chiều (bật nếu mô hình bị lật trái–phải)
      </label>

      <button type="button" onClick={build} disabled={busy}
        style={{ marginTop: 14, padding: "8px 16px", background: busy ? "#94a3b8" : "#92400e", color: "#fff", border: "none", borderRadius: 8, cursor: busy ? "default" : "pointer" }}>
        {busy ? "Đang dựng…" : modelUrl ? "Dựng lại mô hình 3D" : "Dựng mô hình 3D"}
      </button>

      {busy && (
        <div style={{ marginTop: 12 }}>
          <div style={{ height: 8, background: "#e2e8f0", borderRadius: 4 }}>
            <div style={{ height: 8, width: `${progress}%`, background: "#92400e", borderRadius: 4, transition: "width .3s" }} />
          </div>
          <div style={{ fontSize: 13, color: "#475569", marginTop: 4 }}>{step} ({progress}%)</div>
        </div>
      )}
      {error && <div style={{ marginTop: 10, color: "#b91c1c", fontSize: 14 }}>{error}</div>}
      {warnings.map((w, i) => <div key={i} style={{ marginTop: 6, color: "#b45309", fontSize: 13 }}>{w}</div>)}
    </div>
  );
}